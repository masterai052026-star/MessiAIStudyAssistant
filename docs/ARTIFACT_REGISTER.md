# ARTIFACT_REGISTER

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Every expected USDF path with applicability and status | Draft | Project owner (parent/admin) | 2026-12-01 | — | D-03, D-05 |

Owner column: PO = project owner (parent/admin). Last review: 2026-12-01 for all rows.

| Path | Purpose | Applicability | Status | Owner | Last review | Exception reason |
|---|---|---|---|---|---|---|
| AGENTS.md | Canonical agent instructions | Mandatory | Draft | PO | 2026-12-01 | |
| CLAUDE.md | Adapter → `@AGENTS.md` | Mandatory | Approved | PO | 2026-12-01 | |
| GEMINI.md | Adapter (plain instruction; import syntax not verified) | Mandatory | Approved | PO | 2026-12-01 | |
| README.md | Setup, commands, structure | Mandatory | Draft | PO | 2026-12-01 | |
| TASKS.md | Generated active-task snapshot | Mandatory | Generated | PO | 2026-12-01 | |
| HANDOVER.md | Recovery context | Mandatory | Current | PO | 2026-12-01 | |
| CHANGELOG.md | Release changes | Mandatory | Draft | PO | 2026-12-01 | |
| .gitignore | Exclude secrets/runtime data | Mandatory | Approved | PO | 2026-12-01 | |
| .env.example | Safe config template | Applicable (env vars used) | Approved | PO | 2026-12-01 | |
| standards/*.md (13 files) | Local engineering standards | Mandatory | Draft | PO | 2026-12-01 | |
| docs/PID.md … docs/OPERATIONS.md (14 files) | Project documentation | Mandatory | Draft | PO | 2026-12-01 | |
| docs/ARTIFACT_REGISTER.md | This register | Mandatory | Draft | PO | 2026-12-01 | |
| docs/adr/README.md | ADR index | Mandatory | Approved | PO | 2026-12-01 | |
| docs/adr/0001-nextjs-postgresql-stack.md | Stack decision | Applicable | Accepted | PO | 2026-12-01 | |
| docs/adr/0002-ai-manual-mock-default.md | AI mode decision | Applicable | Accepted | PO | 2026-12-01 | |
| docs/adr/0003-parent-operated-gemini-gem.md | Gemini Gem workspace decision | Applicable | Superseded by 0004 | PO | 2026-12-01 | |
| docs/adr/0004-student-self-check-gemini-skill.md | Student self-check with Gemini skill | Applicable | Accepted | PO | 2026-12-01 | |
| docs/adr/0005-claude-api-grading-and-budget.md | Claude API grading + AI budget | Applicable | Accepted | PO | 2026-12-02 | |
| tests/integration/ | DB integration tests with local mock services | Applicable | Active | PO | 2026-12-02 | |
| management/Project_Progress.xlsx | Authoritative tracker | Mandatory | Active | PO | 2026-12-01 | |
| management/SESSION_LOG.md | Exceptional events | Mandatory | Active | PO | 2026-12-01 | |
| src/ | Application source (Next.js native layout: app/, lib/, components/, i18n/) | Mandatory | Active | PO | 2026-12-01 | |
| tests/ | Automated tests (`tests/unit/`) | Mandatory | Active | PO | 2026-12-01 | |
| scripts/ | db-setup, db-migrate, run-next, find_port.py, usdf_tools.py, lib-env | Mandatory | Active | PO | 2026-12-01 | |
| db/migrations/ | Versioned SQL schema | Applicable (persistence) | Active | PO | 2026-12-01 | |
| assets/requirements/ | Source BRD/PRD PDFs (read-only) | Applicable | Approved | PO | 2026-12-01 | |
| config/ | Separate config files | N/A | N/A | PO | 2026-12-01 | Config is `.env` + `next.config.ts` + `tsconfig.json` + `vitest.config.ts` at root (framework convention) |
| infra/ | Infrastructure as code | N/A | N/A | PO | 2026-12-01 | Local single-machine deployment; revisit with hosting decision D-03 |
| .github/workflows, ISSUE_TEMPLATE, PULL_REQUEST_TEMPLATE.md | CI + collaboration | N/A for now | N/A | PO | 2026-12-01 | No Git host chosen (D-05); no placeholder CI. Checks run locally |
| package.json / package-lock.json | Dependency manifest + lockfile (exact pins) | Mandatory | Active | PO | 2026-12-01 | |
| tsconfig.json, next.config.ts, vitest.config.ts | Build/test configuration | Applicable | Active | PO | 2026-12-01 | |
| data/ (git-ignored) | Runtime uploads | Runtime only | — | PO | 2026-12-01 | Never tracked (child data) |
| .venv/ (git-ignored) | Python env with openpyxl for tracker tooling | Local only | — | PO | 2026-12-01 | Owner approved install 2026-12-01 |
