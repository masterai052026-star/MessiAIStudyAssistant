# Standard — SESSION_MANAGEMENT (USDF 3.2 §10, §13)

**Start / resume**
1. Load AGENTS.md, HANDOVER.md, TASKS.md (skip if already current).
2. `git status` + branch; `npm run db:migrate -- --status` if DB work is planned.
3. If `management/.pending/` has files: `.venv/Scripts/python scripts/usdf_tools.py reconcile` before new work.
4. Confirm task ID, acceptance criteria, next action; note session start time (ISO, project TZ assumed Asia/Ho_Chi_Minh — D-06).

**Checkpoint** (after significant work, decisions, before risky ops/task switch, at 50 % context)
One JSON change set (tasks/risks/sessions/ai_usage, changed fields only) → `usdf_tools.py checkpoint changes.json`. Delete the temp JSON afterwards.

**Closure** (before every final report)
Change set incl. session `End`, Build/Test Results, Changed Files, Sync Status and measured AI usage → `usdf_tools.py checkpoint changes.json --close`. Patch HANDOVER.md only if recovery context changed. SESSION_LOG.md only for exceptional events. Check `git status`. Report changed files, evidence, sync status, risks, next action.

**Sync failure**
Workbook open in Excel or locked → tool keeps the change set in `management/.pending/` and reports `SYNC PENDING`; record in HANDOVER; reconcile next session. Never overwrite.

**Verify:** Sessions sheet has one row per session with End and Sync Status; TASKS.md matches workbook (`validate`).
