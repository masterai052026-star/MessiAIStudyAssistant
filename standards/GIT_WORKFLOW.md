# Standard — GIT_WORKFLOW (USDF 3.2 §8)

**Rules**
- Repository initialised locally on branch `main` (2026-12-01). No remote yet (D-05).
- Inspect `git status`/diff before editing; preserve user changes.
- Work on `feat/T-xxx-slug` or `fix/T-xxx-slug` branches; commit messages `T-xxx: summary` (+ agent attribution trailer).
- Commit/push only when the owner asks. Never force-push, rewrite shared history or merge without approval.
- Never commit `.env`, `data/`, `.venv/`, `node_modules/`, `.next/`, workbook lock/backup files (see `.gitignore`).
- CI: none until a Git host is chosen; run checks locally and record evidence. When added, CI must run typecheck, unit tests, build and `npm audit` — no placeholder workflows.

**Verify:** `git status`, `git log --oneline -5`; `.gitignore` covers secrets/runtime data.

**Exceptions:** owner-approved, recorded in HANDOVER.md.
