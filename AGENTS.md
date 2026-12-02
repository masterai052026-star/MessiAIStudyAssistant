# AGENTS.md — Smart Learning AI

**USDF version: 3.2** · Canonical instructions for every AI agent (Claude Code, Cursor, Gemini CLI, …). Adapters (`CLAUDE.md`, `GEMINI.md`) only point here.

## Purpose
Private family learning platform for a Grade 5 student in Vietnam (BRD/PRD v1.0, `assets/requirements/`). Parent (admin) manages curriculum, assignments, grading review and AI budget; student submits paper homework, practises and sees own progress. Not public SaaS.

## Stack (approved 2026-12-01, see [ADR-0001](docs/adr/0001-nextjs-postgresql-stack.md))
Next.js 16 (App Router, TypeScript, React 19) · PostgreSQL (local service, driver `pg`, SQL migrations in `db/migrations/`) · `@anthropic-ai/sdk` 1.16.0 for Claude API grading (ADR-0005) · `nodemailer` for parent e-mail · Vitest · Python 3 + openpyxl for `scripts/usdf_tools.py` (in `.venv/`). Dev server port **3002** (auto-increments if busy).

## Repository map
| Path | Content |
|---|---|
| `src/app/` | Routes: `student/*`, `admin/*`, `api/*`, `login`, `setup`, `activate`; server actions in `src/app/actions/` |
| `src/lib/` | Domain logic: `auth`, `rbac`, `grading`(+`grading-core` pure), `ai`/`quota`, `llm-grader`/`llm-catalog`/`ai-reports` (Claude + budget), `learning`, `notify`, `gemini` (optional self-check), `db`, `storage`, `files`, `queries` |
| `src/i18n/` | `messages.ts` (vi default, en) |
| `db/migrations/` | Forward-only SQL migrations (`NNNN_name.sql`) |
| `tests/unit/`, `tests/integration/` | Vitest unit tests; DB integration tests with a local mock Anthropic server |
| `scripts/` | `db-setup.mjs`, `db-migrate.mjs`, `run-next.mjs`, `find_port.py`, `usdf_tools.py` |
| `docs/` | PID, BA, BRD, PRD, SRS, ARCHITECTURE, TDD, DATABASE, API, UI_UX, TESTING, SECURITY, DEPLOYMENT, OPERATIONS, ARTIFACT_REGISTER, `adr/` |
| `standards/` | Local engineering standards (see below) |
| `management/` | `Project_Progress.xlsx` (authoritative tracker), `SESSION_LOG.md` |

## Commands
```
npm install                     # deps
npm run db:setup                # one-time: create role+DB from PG_ADMIN_URL in .env
npm run db:migrate              # apply migrations
npm run dev                     # find free port from 3002, migrate, start dev server
npm run typecheck && npm test   # TS + unit tests
npm run build                   # production build
.venv/Scripts/python scripts/usdf_tools.py validate|checkpoint <json> [--close]
```

## Core prohibitions
- Never read, print or commit `.env` or any secret; never put credentials in code, logs, docs or the tracker.
- No child data to an AI provider unless `enabled AND child_data_approved` (owner-approved). No paid AI calls without an owner-approved budget; never auto top-up. Never send student names/ids to an LLM.
- Tests and agents never call the real Anthropic API (use the local mock); never enable the provider or switch `ai_mode` on the owner's behalf except temporarily inside a test that restores it.
- Never invent extracted text, scores, test results or metrics. Pending/superseded grading results never count.
- Never render raw AI/HTML output; render structured fields as text.
- No destructive DB migration, data deletion, force push or production deploy without explicit owner approval.

## Approval gates (owner = parent/admin)
Scope changes · architecture/stack changes · new paid services or AI providers · production deployment/hosting · destructive data actions · credential changes · external publication · git push/force push · irreversible ops.

## Task routing
Features → `docs/PRD.md` + `docs/SRS.md` (requirement IDs) → `docs/TDD.md`. Data → `docs/DATABASE.md` + `docs/SECURITY.md`. Interfaces → `docs/API.md`. UI → `docs/UI_UX.md` + `standards/UI_UX.md`. Tests → `docs/TESTING.md`. Release → `docs/DEPLOYMENT.md`, `docs/OPERATIONS.md`. Tracker → `standards/PROJECT_MANAGEMENT.md`.

## Quality gates
`npm run typecheck`, `npm test`, `npm run build` must pass; new behaviour needs tests linked to requirement IDs; i18n keys exist in vi+en (enforced by type + `tests/unit/i18n.test.ts`); authorization checked server-side on every action/route; WCAG 2.2 AA target, 320–1920 px.

## Session procedure ([standards/SESSION_MANAGEMENT.md](standards/SESSION_MANAGEMENT.md))
- **Start:** load AGENTS.md, HANDOVER.md, TASKS.md only; check `git status`; run `usdf_tools.py reconcile` if `management/.pending/` exists; confirm task ID + acceptance criteria.
- **Checkpoint:** after significant work/decisions or before risky ops — one change set → `usdf_tools.py checkpoint`.
- **Closure (before every final report):** change set with tasks, risks, session `End`, measured AI usage → `checkpoint --close`; patch HANDOVER.md only if recovery context changed.

## Context thresholds ([standards/LLM_RESOURCE_MANAGEMENT.md](standards/LLM_RESOURCE_MANAGEMENT.md))
<40% normal · 40–49% monitor · 50–59% checkpoint if state changed · **60% = mandatory compaction**: pause, flush changes since last checkpoint, then compact (`/compact`, user-triggered) or start a fresh session · 70–79% stop new work and recover · ≥80% emergency, fresh session. Never fabricate percentages; if telemetry is unavailable, checkpoint at task boundaries.
**Recovery after compaction:** reload AGENTS.md, HANDOVER.md, TASKS.md; verify `git status`, DB migration status and last evidence; resume only when consistent.

## Definition of Done
Acceptance criteria met · code and docs consistent · typecheck/tests/build passed (or owner-approved exception) · evidence recorded in tracker · no blocking defect · tracker + HANDOVER synced. Otherwise In Progress / In Review / Blocked.

## Standards
[PROJECT_STRUCTURE](standards/PROJECT_STRUCTURE.md) · [DOCUMENTATION](standards/DOCUMENTATION.md) · [DEVELOPMENT](standards/DEVELOPMENT.md) · [CODING](standards/CODING.md) · [UI_UX](standards/UI_UX.md) · [TESTING](standards/TESTING.md) · [SECURITY](standards/SECURITY.md) · [GIT_WORKFLOW](standards/GIT_WORKFLOW.md) · [DEPLOYMENT](standards/DEPLOYMENT.md) · [AI_COLLABORATION](standards/AI_COLLABORATION.md) · [SESSION_MANAGEMENT](standards/SESSION_MANAGEMENT.md) · [PROJECT_MANAGEMENT](standards/PROJECT_MANAGEMENT.md) · [LLM_RESOURCE_MANAGEMENT](standards/LLM_RESOURCE_MANAGEMENT.md)

## Approved exceptions
- `.github/` and CI: N/A until a Git host is chosen (TBD owner). Checks run locally.
- `config/`, `infra/`: N/A — configuration is `.env` + `next.config.ts`; local deployment only (see `docs/ARTIFACT_REGISTER.md`).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
