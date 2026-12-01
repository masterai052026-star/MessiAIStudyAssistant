# ARCHITECTURE

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| System context, components, data flows, deployment topology, trade-offs | Draft | Project owner (parent/admin) | 2026-12-01 | All P0 | D-03 hosting/HTTPS, D-04 AI provider |

## Context
```
 Student / Parent browser (laptop, phone)
        │  HTTP (localhost) / HTTPS (TBD for LAN/mobile)
        ▼
 ┌──────────────────────── Next.js 16 server (Node 24, port 3002) ────────────────────────┐
 │ React Server Components + Server Actions   Route handlers /api/*   In-process worker     │
 │ src/app/student/*  src/app/admin/*         submissions, files,      (grading jobs,       │
 │                                            status, export           5 s tick + kick)     │
 │                         src/lib: auth · rbac · grading · ai/quota · storage · queries    │
 └───────────────┬─────────────────────────────────────────────┬──────────────────────────┘
                 │ pg (pool, least-privilege role slai_app)     │ fs (private)
                 ▼                                              ▼
        PostgreSQL 19 (local service)                 data/uploads/YYYY-MM/<random>.jpg|png|pdf
        DB smart_learning_ai                          (git-ignored, never under public/)
                                   AI providers: manual + mock only (no network calls).
                                   local/api modes are gated and not integrated (P1, D-04).
```

## Components
| Component | Responsibility | Key files |
|---|---|---|
| Auth & RBAC | Sessions, tokens, role + student-link checks | `lib/auth.ts`, `lib/rbac.ts` |
| Curriculum | Grades/subjects/versions/topics/resources/rubrics | `actions/admin.ts`, `admin/curriculum` |
| Submission intake | Multipart upload, magic-byte validation, private storage | `api/submissions`, `lib/files.ts`, `lib/storage.ts` |
| Grading engine | Job queue, mock/manual drafts, review state machine, mastery evidence | `lib/grading.ts`, `lib/grading-core.ts` |
| AI governance | Provider gating, budget reservation/settlement | `lib/ai.ts`, `lib/quota.ts` |
| Planning & dashboards | Assignments, goals, SQL metrics | `lib/queries.ts`, `admin/plans`, `student/*` |
| i18n | vi/en dictionary, locale persistence | `src/i18n/*` |
| Audit | Append-only event log | `lib/audit.ts` |

## Key data flow — grading
Upload → validate all files → write files → TX{submission + pages + job(idempotency key)} → kick worker → worker claims job (`SKIP LOCKED`) → gate provider → (mock) reserve budget → draft result `pending_review` → settle → submission `awaiting_review` → parent accept/override → TX{supersede old accepted, accept new, rebuild mastery evidence} → dashboards read accepted only.

## Technology choices & trade-offs
- **Next.js full-stack** (ADR-0001): one deployable, server components keep DB access server-side; trade-off: in-process worker is single-node (acceptable for one family; move to a separate worker if scaled).
- **PostgreSQL** (owner decision 2026-12-01): transactions, row locks, partial unique indexes, JSONB; local service already installed.
- **Raw SQL + `pg`** instead of an ORM: few tables, explicit SQL, fewer dependencies; migrations are plain SQL with checksums.
- **No AI network calls in P0** (ADR-0002): satisfies BRD constraints until a child-approved provider exists.
- **Server Actions + redirects with codes**: forms work without client JS; errors translated.

## Deployment topology
Local only (developer/family machine): Next.js dev/prod server on 3002, PostgreSQL on 5432. Production hosting, HTTPS and backups: TBD (D-03) — see `docs/DEPLOYMENT.md`.
