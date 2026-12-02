# HANDOVER

_Last updated: 2026-12-02 (session S-2026-12-02-02, Claude Code). Recovery context only — `management/Project_Progress.xlsx` is authoritative; `TASKS.md` is its generated snapshot._

## Where the project stands
| Area | State | Ref |
|---|---|---|
| USDF 3.2 structure, docs, standards, tracker | Done | T-001 |
| PostgreSQL `smart_learning_ai` (role `slai_app`), migrations **0001–0004 applied** | Done | T-002, `db/migrations/` |
| P0 web app (auth/RBAC, curriculum, upload+camera, grading workflow, plans, dashboards, vi/en, AI gating/budgets, audit/export/delete) | In Review (unit + smoke tested; no formal E2E yet) | T-003…T-011 |
| UI theme "Midnight Ocean" (black + ocean blue) | Done, on `main` | commit `450e979` |
| **Automatic grading via Claude API** (default `claude-sonnet-5-5`, selectable Sonnet/Haiku/Opus 5.5) | **Live**: first real grading OK 2026-12-02 (submission #108, Sonnet 5.5, 3 731 in / 1 125 out tokens, USD 0.0187, 12 s, draft 6/10 pending parent review) | T-019, ADR-0005 |
| **AI Budget & Usage** (`/admin/ai-usage`): model, prices, monthly/daily USD, per-student calls/day, pages, tokens, effort, key check, call log, breakdowns, forecast | In Review | T-019 |
| Parent e-mail on submission (Settings → Email thông báo; SMTP in `.env`) | In Review; SMTP not configured yet | T-020 |
| Learning progress per subject (`/admin/reports` "Quá trình học tập", `/student/progress`) | In Review | T-020 |
| AI result visibility A/B/C (Settings → "Cách trả kết quả AI cho con"), upload without question, client photo downscale (≤1600 px JPEG 85 %) | In Review (browser + integration tested) | T-021, ADR-0005 amendment |
| AI Budget donut charts (money/tokens vs monthly budget) + wide provider card; **Media management** `/admin/media` (view/size/date/delete files, ADM-02, migration 0004) | In Review (browser tested) | T-023 |
| Student self-check with Gemini **skill** (`/student/grading`) | Built, **DISABLED on owner request 2026-12-02** ("only Claude"); code kept, re-enable in Settings → optional Gemini section | T-018, ADR-0004 |

## Live configuration (DB, 2026-12-02)
- `ai_mode = api` (set by owner 2026-12-02).
- `ANTHROPIC_API_KEY` present in `.env` (added by owner 2026-12-02; free `models.retrieve` check OK; running server sees it). Anthropic org: USD 5 prepaid credit, auto-reload OFF.
- Provider "Anthropic Claude": model `claude-sonnet-5-5`, **enabled=true, child_data_approved=true** (owner, 2026-12-02), monthly limit USD 4, daily 0.50, 20 calls/student/day, 6 pages, 8000 output tokens, effort medium.
- Owner submissions #7 and #73 are `needs_clarification` (old missing-question rule) and #79 is `awaiting_review` (graded before API mode); owner can press "Chấm lại". #108 = first real AI draft, awaiting review.
- `student_gemini_enabled = false`. Parent e-mail + notify toggle set by owner (SMTP not configured yet, so no mail is sent).
- `ai_result_visibility` = **A show_pending** (owner choice): child sees the AI draft at once; counts after parent accepts.
- Question text is optional on upload (photo + subject); photos are downscaled client-side to ≤1600 px JPEG 85 %.
- Owner's parent account exists (`/setup` closed). Tests use only `zz_*` synthetic users and delete them.

## Git
Remote `origin` = GitHub `masterai052026-star/MessiAIStudyAssistant`. Branch `main`: all work up to session S-2026-12-02-02 committed and pushed (see `git log -3`; working tree clean). Owner rule 2026-12-02: every commit has a descriptive message (what changed and why) and the agent reports it to the owner. Old branch `feat/ui-dark-navy` on remote equals an earlier main (can be deleted with owner approval).

## Owner decisions recorded
Next.js + PostgreSQL (ADR-0001) · AI results always **parent-reviewed** before they count · Claude chosen over Gemini API (Gemini API terms forbid apps likely used by under-18s) and OpenAI (ZDR needed for under-13 data) — ADR-0005, D-04 · Sonnet 5.5 default, model selectable · prepaid ~USD 4–5, auto-reload off, monthly cap in app and on Anthropic Console · Gemini skill self-check disabled, may be re-activated later · port 3002 · work directly on `main`, commit/push only when the owner asks.

## Exact next actions
1. **Owner:** review/accept #108 (first real AI draft); optionally "Chấm lại" #79, #73, #7. Decide D-03 hosting (agent proposal 2026-12-02: small VPS 2 vCPU/2–4 GB, Docker-free systemd + Caddy HTTPS + nightly pg_dump/uploads backup).
2. **Owner (optional e-mail):** Gmail App password → `SMTP_*` lines in `.env` (template in Settings / `.env.example`) → restart → "Gửi email thử".
3. **Agent, after the first 3–5 real gradings:** compare AI vs parent scores (T-013), read real cost per submission in Ngân sách AI → Nhật ký, tune model/effort if needed; check the AI handles photos without typed question.
4. **Before any deployment (owner deferred 2026-12-02):** follow `docs/DEPLOYMENT.md` → *Pre-production checklist* — T-022 security fixes A1–A6 (A1 login-throttle bypass is High once public), then T-017 hosting/HTTPS/backup (D-03).
5. **English learning (T-025) — start ONLY when the owner says "implement phần tiếng Anh":** design canvas https://claude.ai/artifact/VaGfdAHDZmxAyijjP3Nzoi (student desktop + phone, parent settings/history); scope, safety and cost in the tracker row T-025 (Haiku 5.5, ~USD 0.0005/question, 60 questions/day).
6. **Agent backlog:** T-012 (E2E tool, proposed Playwright; a11y/viewport checks), T-014 (curriculum topics — owner), T-015 P1 (FB-01, ENG-01/02, TUT-01, LRN-01 rest), T-017 (hosting/HTTPS/backup — owner).

## How to resume (verified commands)
```
npm run dev                      # port check from 3002 + migrations + server → http://localhost:3002
npm run typecheck && npm test    # 116 tests (unit + integration vs local mock Anthropic; needs DATABASE_URL)
npm run build
npm run db:migrate -- --status   # expect 0001..0004 applied
.venv/Scripts/python scripts/usdf_tools.py validate
```

## Gotchas
- An older `next dev` of this project may still hold 3002; a second `npm run dev` then picks 3003, **rewrites `PORT=3003` in `.env`** and exits. Fix: `node -e 'import("./scripts/lib-env.mjs").then(m=>m.updateEnv({PORT:"3002"}))'`. Stopping the old process needs owner permission.
- After deleting/re-creating a client component, a long-running dev server can serve a stale client bundle (hydration mismatch) → restart the dev server.
- 2026-12-02: the dev server started 09:03 kept serving the OLD `/api/files/[id]` route (deleted page → 404 instead of 410) and may run old grading-worker code; production build verified 410. **Restart `npm run dev`** (owner) after pulling these changes.
- Bash heredocs containing backticks/``` break in this harness: write Python/JS patch scripts to the scratchpad and run them.
- `.env` must never be read or printed; check keys with `grep -c '^NAME=' .env`. A URL password containing `@` must be `%40`.
- `@anthropic-ai/sdk` 1.x sends the key as `Authorization: Bearer` (not `x-api-key`).
- `next dev` appends a `nextjs-agent-rules` block to AGENTS.md — keep it.
- Integration test (`tests/integration/api-grading.test.ts`) temporarily enables the Claude provider row and restores it; it skips if real jobs are queued.

## Open owner decisions
D-01 book series · D-02 English baseline · D-03 hosting/HTTPS/backup · D-05 CI (Git host = GitHub) · D-06 milestone dates & time zone · D-07 retention (see `docs/PID.md`; D-04 and D-08 resolved).
