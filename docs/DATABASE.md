# DATABASE

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Data model, constraints, migrations, access control, retention, backup | Draft | Project owner (parent/admin) | 2026-12-01 | CUR-01, SUB-01, GRD-*, PLAN-01, DASH-01, AI-02, ADM-01 | Retention period (D-07), backup schedule (D-03) |

## Engine & access
PostgreSQL 19 (local Windows service `postgresql-x64-19`, port 5432). Database `smart_learning_ai` (UTF8) owned by role **`slai_app`** (LOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE). `CONNECT` revoked from PUBLIC. Credentials only in `.env` (`DATABASE_URL`), created by `npm run db:setup` from a temporary superuser URL that the script removes afterwards. RLS: not enabled — authorization is enforced in application queries (single app role); revisit if more clients connect (NFR-SEC-1).

## Migrations
`db/migrations/NNNN_name.sql`, applied by `scripts/db-migrate.mjs` in order, one transaction each, recorded in `schema_migrations(version, checksum)`. A modified applied file aborts (checksum mismatch). Forward-only; destructive changes need owner approval and a backup.

## Model (migration 0001)
| Table | Purpose | Key constraints |
|---|---|---|
| users | Admin/student accounts | unique lower(username); role/locale/ai_language CHECKs |
| auth_sessions, auth_tokens | Session + invite/reset tokens (SHA-256 hashes only) | FK cascade |
| grades, subjects | Grade list; subjects per grade | unique(grade_id, code) |
| students, parent_students | Student profile; parent↔student links (multi-student ready) | unique user_id |
| curriculum_versions, topics, resources | Versioned topic tree per subject | ≤1 `active` version per subject (partial unique index); resource URL http(s) |
| rubrics | Criteria JSONB, max_score > 0 | |
| assignments, goals | Tasks, due dates, minutes; daily/weekly goals | minutes 0–1440 |
| submissions, submission_pages | Homework + private file references | status CHECK; mime CHECK; unique(page_no); page file either stored (`storage_key`) or deleted (`deleted_at`, `deleted_by`) — CHECK |
| grading_jobs | Async jobs | unique idempotency_key |
| grading_results | Revisioned results with reviewer/reason/timestamps | unique(submission, revision); ≤1 accepted; 0 ≤ score ≤ max_score |
| mastery_evidence | One row per submission from its accepted result | unique submission_id |
| ai_providers, ai_usage | Provider gating; reservations/settlements per month | limits ≥ 0; env-var name pattern |
| settings | ai_mode, upload limits | |
| audit_log | Append-only events | index created_at |

Migration 0002 (non-destructive): `grading_results.source` also allows `self_check`; setting `student_gemini_enabled=false`. Settings keys `gemini_skill_name[:SUBJECT]`, `gemini_skill_trigger`.

Migration 0004 (non-destructive, ADM-02): `submission_pages.storage_key` nullable + `created_at`, `deleted_at`, `deleted_by`; CHECK file-or-deleted; partial index on live pages. Deleting a media file keeps the page row, the submission, results and evidence.

Migration 0003 (non-destructive, ADR-0005): `ai_providers` + api_type, prices per MTok, daily_cost_limit, per_student_daily_calls, max_pages_per_call, max_output_tokens, effort, terms_url, notes; `ai_usage` + model, student/subject/submission, latency_ms, outcome, error, request_id; `grading_results.source` + `ai`; seeds disabled provider "Anthropic Claude" (claude-sonnet-5-5, USD 4/month); settings `parent_email`, `notify_on_submit`.

Reference data seeded: Grade 5 + six PRD subjects; providers *Manual* and *Mock* (free, enabled); settings. No people, topics or scores are seeded.

## Retention & deletion
Student deletion cascades all student-scoped rows; files deleted from `data/uploads`. Audit rows keep `actor_id` nulled on user deletion. Retention period for audit/backups: TBD (owner, D-07, 2026-12-15).

## Backup & recovery
Not yet configured (risk R-005). Proposed: nightly `pg_dump -Fc smart_learning_ai` + copy of `data/uploads`, restore test monthly — owner to approve (D-03). Restore: `pg_restore -d smart_learning_ai <file>` into an empty DB, then copy uploads.
