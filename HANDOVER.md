# HANDOVER

_Last updated: 2026-12-01 (session S-2026-12-01-01, Claude Code). Recovery context only — the tracker is authoritative._

## State
- USDF 3.2 structure initialised (T-001). P0 web app implemented (T-003…T-011, all **In Review**: typecheck, 57 unit tests, `next build` and a DB-backed smoke test pass; formal integration/E2E/a11y suites (T-012) not yet written).
- Database switched from SQLite to **PostgreSQL** at owner request (ADR-0001). Migration `db/migrations/0001_initial_schema.sql`, scripts `db-setup.mjs` / `db-migrate.mjs` written.
- **T-002 Done:** role `slai_app` + DB `smart_learning_ai` created, migration 0001 applied, `DATABASE_URL` in `.env` (superuser URL removed). Dev server runs at **http://localhost:3002**.
- Smoke test 2026-12-01 (synthetic accounts, all data removed afterwards): 36/36 pass — all 20 pages render, upload/validation, clarification, mock grading → pending review, isolation 404s, export, AI usage settle. DB currently has **no users**: `/setup` is open for the owner.
- Next.js `next dev` appends a managed `nextjs-agent-rules` block to AGENTS.md (keep it; it is re-created anyway).

## Git
Local repo, branch `main`, **no commits yet**, no remote. Everything is untracked (owner has not asked for a commit).

## Environment facts
- PostgreSQL 19 service `postgresql-x64-19` listening on 5432.
- Ports 3000 and 3001 are used by other apps (left untouched); this app uses **3002** (`scripts/find_port.py --start 3002`).
- Python `.venv/` with openpyxl 3.1.5 for `scripts/usdf_tools.py`.

## Decisions this session
Owner approved: USDF + P0 build; Next.js; PostgreSQL with dedicated role `slai_app` + DB `smart_learning_ai` created by script; openpyxl in `.venv`; port 3002. AI limited to manual/mock (ADR-0002).

## Exact next action
1. Owner opens http://localhost:3002 → `/setup` creates the parent account, then adds the student and curriculum topics.
2. T-012: agree E2E tool (proposed Playwright) with owner; add DB integration tests for accept/override/mastery and budget concurrency.
3. Note: a URL password containing `@` must be percent-encoded (`%40`) in `.env` URLs.

## Open owner decisions
D-01 book series · D-02 English baseline · D-03 hosting/HTTPS/backup · D-04 AI provider · D-05 Git host/CI · D-06 milestone dates & time zone · D-07 retention (see `docs/PID.md`).
