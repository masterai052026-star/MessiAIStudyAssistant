# Smart Learning AI

Private family learning platform for a Grade 5 student in Vietnam: paper-homework capture, parent-reviewed grading, curriculum and mastery tracking, schedules and dashboards, bilingual (Tiếng Việt / English). Release 0.1 implements the PRD **P0** scope with AI limited to *manual* and *mock* modes ([ADR-0002](docs/adr/0002-ai-manual-mock-default.md)).

Agents: start with [AGENTS.md](AGENTS.md) (USDF 3.2).

## Requirements
- Node.js ≥ 24, npm
- PostgreSQL (tested target: local PostgreSQL 19 service on port 5432) and its superuser password for one-time setup
- Python 3 (port finder; `.venv` with `openpyxl` for the progress tracker)

## Setup
```bash
npm install
python -m venv .venv && .venv/Scripts/python -m pip install openpyxl   # tracker tooling (Windows path)
```
Add a temporary superuser URL to `.env` (never commit it):
```
PG_ADMIN_URL=postgres://postgres:<password>@localhost:5432/postgres
```
Then:
```bash
npm run db:setup     # creates role slai_app + database smart_learning_ai, writes DATABASE_URL, removes PG_ADMIN_URL
npm run dev          # picks a free port from 3002, applies migrations, starts Next.js
```
Open the printed URL (default **http://localhost:3002**) → `/setup` creates the parent account (only while none exists).

## Commands
| Command | What it does |
|---|---|
| `npm run dev` | Port check (from 3002) + migrations + dev server |
| `npm run build` / `npm start` | Production build / server (also port check + migrations) |
| `npm run db:setup` | One-time role/DB creation from `PG_ADMIN_URL` |
| `npm run db:migrate` (`-- --status`) | Apply / list SQL migrations in `db/migrations/` |
| `npm run typecheck` | TypeScript check |
| `npm test` | Vitest unit tests |
| `.venv/Scripts/python scripts/usdf_tools.py validate` | Validate USDF structure + tracker workbook |

## Configuration
See [.env.example](.env.example) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Port: default 3002; if busy, the next free port is used and printed (other apps on 3000/3001 are left untouched).

## Structure
```
src/app/        routes (student/*, admin/*, api/*, login, setup, activate) + server actions
src/lib/        auth, rbac, grading, ai/quota, db, storage, queries
src/i18n/       vi/en messages
db/migrations/  SQL migrations
tests/unit/     unit tests
scripts/        db-setup, db-migrate, run-next, find_port.py, usdf_tools.py
docs/           PID BA BRD PRD SRS ARCHITECTURE TDD DATABASE API UI_UX TESTING SECURITY DEPLOYMENT OPERATIONS ARTIFACT_REGISTER adr/
standards/      engineering standards
management/     Project_Progress.xlsx (tracker), SESSION_LOG.md
assets/requirements/  BRD/PRD source PDFs
```

## Documentation
[PRD](docs/PRD.md) · [SRS](docs/SRS.md) · [Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [API](docs/API.md) · [Security](docs/SECURITY.md) · [Testing](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md) · [Operations](docs/OPERATIONS.md) · [Artifact register](docs/ARTIFACT_REGISTER.md)

## Troubleshooting
- `DATABASE_URL is not configured` → run `npm run db:setup`.
- `password authentication failed` during `db:setup` → check the superuser password in `PG_ADMIN_URL`.
- Camera does not open on a phone → browsers require HTTPS outside localhost; use upload, or set up HTTPS (D-03).
- Submission stays *queued* → keep the server running; the worker checks every 5 s.
