# DEPLOYMENT

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Environments, setup, release, migrations, smoke tests, rollback | Draft | Project owner (parent/admin) | 2026-12-02 | NFR-SEC-1, NFR-DATA-1 | D-03 hosting/HTTPS, D-05 Git host/CI |

## Environments
| Env | Where | Status |
|---|---|---|
| Development | This Windows machine: Node 24, PostgreSQL 19 service (5432), Python 3.13 `.venv` | Active |
| Test | Separate Postgres DB for integration tests | Planned (T-012) |
| Production (family use) | Proposal: VPS Vietnam/Singapore 2 vCPU/2 GB + Caddy HTTPS (see checklist below) | TBD (D-03); deferred by owner 2026-12-02; requires owner approval |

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

## Pre-production checklist (security review 2026-12-02, task T-022 / T-017)
Status: **not started — owner decided to deploy later** (discussion only on 2026-12-02). Do every item before the site is reachable from the internet. LAN-only use at home is acceptable as is.

### A. Code fixes before going public (T-022, agent)
| # | Issue | Severity | Where | Fix |
|---|---|---|---|---|
| A1 | Login throttle bypass: key uses client-controlled `X-Forwarded-For`; counter in memory (lost on restart) | **High** when public | `src/lib/auth.ts` (throttle), `src/app/actions/account.ts` `loginAction` | Throttle per account (+ per trusted IP) in a DB table; trust `X-Forwarded-For` only from the configured proxy (`TRUST_PROXY`); lockout + audit |
| A2 | Username enumeration by timing (unknown user skips scrypt) | Low | `loginAction` | Always run `verifyPassword` against a dummy hash |
| A3 | No page Content-Security-Policy; no HSTS | Medium | `next.config.ts` | Add CSP (`default-src 'self'; script-src 'self'` + Next nonces if needed; `img-src 'self' blob: data:`; `frame-ancestors 'none'`); HSTS at the reverse proxy |
| A4 | Open redirect: `safeBack` accepts `/\evil.com`; admin actions redirect to the unvalidated form field `back` | Low | `account.ts` `safeBack`; `admin.ts` (`back` in curriculum actions) | One shared `safeBack` rejecting `//`, `/\`, schemes; use it everywhere |
| A5 | Password change keeps other sessions alive | Low | `account.ts` `changePasswordAction` | Delete the user's other `auth_sessions` rows |
| A6 | No rate limit on upload/status APIs | Low | `/api/submissions`, `/api/submissions/[id]/status` | Rate limit at the proxy (+ optional app limit); reject non-integer ids with 404 |

Each fix needs a unit/integration test; then `typecheck`, `test`, `build` green.

### B. Hosting (D-03, owner decision; proposal 2026-12-02)
- Needs: one long-running Node process (in-process grading worker), PostgreSQL, persistent disk for uploads, **HTTPS** (phone camera requires a secure context), outbound HTTPS to Anthropic + SMTP. Serverless (Vercel/Netlify) and cPanel shared hosting do not fit without redesign.
- Size: 2 vCPU / 2 GB RAM (+2 GB swap; 4 GB is comfortable), 30–40 GB SSD, Ubuntu 24.04 LTS, region **Vietnam or Singapore** (~30–50 ms).
- Recommended: Vietnamese VPS (~USD 5–6/month) + .com domain (~USD 12/year). Alternatives: DigitalOcean/Vultr/Lightsail Singapore (~USD 6–12); home machine + Cloudflare Tunnel (USD 0, machine must stay on). Not recommended: Oracle Always Free (capacity/reclaim risk for child data), Hetzner (2026 price rise; far, or expensive in Singapore). Verify prices on the provider site before buying.
- Expected running cost: ~USD 7/month server + ~USD 1–2/month Claude (measured USD 0.0187 per graded submission, 2026-12-02).

### C. Server hardening (T-017, agent writes scripts/docs, owner runs with approval)
- Reverse proxy **Caddy** (automatic HTTPS, HSTS, overwrites `X-Forwarded-For`, request size limit ~25 MB, rate limits) → `next start` on 127.0.0.1:3002 via **systemd** (non-root user, `Restart=always`).
- Firewall (ufw): allow 22/80/443 only; SSH key-only, no root login; fail2ban; unattended security upgrades.
- PostgreSQL listens on localhost only; app role `slai_app` (no superuser); strong password.
- `.env` mode 600 owned by the app user; new `ANTHROPIC_API_KEY` for production (separate workspace + spend limit); `COOKIE_SECURE=true`; `APP_BASE_URL=https://<domain>`.
- Optional strong layer: Cloudflare in front, or **Cloudflare Access** allowing only the family's e-mail addresses.
- Never expose port 3002 or `npm run dev` to the internet (dev server is HTTP and binds all interfaces).

### D. Backup & recovery
- Nightly `pg_dump` + `data/uploads` archive, encrypted, copied off-server (e.g. rclone → Google Drive); keep 14 daily + 6 monthly; monthly restore test.
- Backup before every release (`npm start` runs migrations).

### E. Go-live smoke test
HTTPS + HSTS header present · login throttle blocks after 5 failures (also with forged `X-Forwarded-For`) · student cannot open `/admin` or another student's file (404) · phone camera upload works · AI grading job completes and its cost appears in AI Budget · test e-mail sends · backup job runs and a restore succeeds.
