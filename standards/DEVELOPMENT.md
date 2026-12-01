# Standard — DEVELOPMENT (USDF 3.2 §6)

**Rules**
- Plan before coding: task ID, requirement IDs, acceptance criteria, affected files, risks, test plan, estimate. Material scope/architecture changes need owner approval.
- Use the approved stack (ADR-0001). New dependencies: maintained, licence-checked, pinned exact versions in `package.json`; justify in the change. No high-risk/unapproved deps.
- Configuration in `.env` (never committed) with safe examples in `.env.example`; validate at startup (`db.ts` throws when `DATABASE_URL` missing).
- Data changes via new migration files only; never edit applied migrations; destructive migrations need owner approval + backup.
- Review the diff for correctness, authz, i18n keys, error states and requirement coverage; remove debug code.
- Validate: `npm run typecheck`, `npm test`, `npm run build`; record commands/results in the tracker.

**Verify:** the three commands pass; `npm run db:migrate --status` shows no pending migrations after a schema change.

**Exceptions:** owner-approved, recorded in the task's Evidence column with residual risk.
