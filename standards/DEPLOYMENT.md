# Standard — DEPLOYMENT (USDF 3.2 §8)

**Rules**
- Environments per `docs/DEPLOYMENT.md`; production hosting needs explicit owner approval (D-03).
- Port: default 3002, chosen by `scripts/find_port.py` on every `dev`/`start`; never kill processes on other ports; report the actual URL.
- Release checklist: checks pass → backup DB + uploads → build → migrate → smoke test → record evidence. Child-facing AI stays disabled until release-gate tests pass (PRD).
- Mobile camera requires HTTPS; do not expose the dev server to the network without HTTPS and owner approval.
- Verify actual deployment state; never claim a release without smoke-test evidence.

**Verify:** smoke test in `docs/DEPLOYMENT.md`; `npm run db:migrate -- --status` shows no pending migrations.

**Exceptions:** owner-approved, with rollback plan.
