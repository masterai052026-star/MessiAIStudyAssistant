# DEPLOYMENT

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Environments, setup, release, migrations, smoke tests, rollback | Draft | Project owner (parent/admin) | 2026-12-01 | NFR-SEC-1, NFR-DATA-1 | D-03 hosting/HTTPS, D-05 Git host/CI |

## Environments
| Env | Where | Status |
|---|---|---|
| Development | This Windows machine: Node 24, PostgreSQL 19 service (5432), Python 3.13 `.venv` | Active |
| Test | Separate Postgres DB for integration tests | Planned (T-012) |
| Production (family use) | TBD — same machine or home server with HTTPS | TBD (D-03); requires owner approval |

## Prerequisites
Node ≥ 24, npm, PostgreSQL superuser access once (for `db:setup`), Python 3 (port finder; `.venv` with openpyxl for tracker tooling).

## Configuration (`.env`, git-ignored; template `.env.example`)
| Variable | Purpose |
|---|---|
| `DATABASE_URL` | App role connection (written by `db:setup`) |
| `PG_ADMIN_URL` | Temporary superuser URL for `db:setup` only; removed automatically |
| `PORT` | Written by `scripts/find_port.py` (default **3002**) |
| `COOKIE_SECURE` | `true`/`false` override (default: secure when HTTPS or production) |
| `STORAGE_DIR` | Upload directory (default `data/uploads`) |
| `ANTHROPIC_API_KEY` | Claude API key (secret; dedicated workspace with spend limit) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Parent e-mail (Gmail: App password) |
| `APP_BASE_URL` | Base URL used in e-mail links (default `http://localhost:<PORT>`) |

## Port
Default **3002** (owner request). `npm run dev`/`npm start` run `find_port.py --start 3002 --write-env .env` first: if 3002 is busy it moves to 3003, 3004 … and prints the URL. It never stops processes on other ports (3000/3001 were in use by other apps on 2026-12-01).

## First-time setup
```
npm install
# add PG_ADMIN_URL=postgres://postgres:<password>@localhost:5432/postgres to .env
npm run db:setup        # creates role slai_app + DB smart_learning_ai, writes DATABASE_URL, removes PG_ADMIN_URL
npm run dev             # migrates, prints http://localhost:3002
# open /setup to create the parent account
```

## Release (production) — requires owner approval
`npm ci` → `npm run typecheck && npm test` → backup DB + uploads → `npm run build` → `npm start` (runs migrations) → smoke test.

## Smoke test
Login page renders (vi/en) · login as parent · Students page lists students · upload one PNG as student → status `awaiting_review` · accept → score on student Progress.

## Rollback
Code: redeploy previous build. DB: migrations are forward-only — restore the pre-release `pg_dump` if a migration must be undone (owner approval; destructive).
