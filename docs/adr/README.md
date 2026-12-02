# Architecture Decision Records

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Index of significant decisions | Approved (index) | Project owner (parent/admin) | 2026-12-01 | — | — |

One file per decision: `NNNN-slug.md` with ID, date, status, context, alternatives, decision, rationale, consequences, superseded-by. Never edit an accepted ADR's decision; supersede it with a new ADR.

| ADR | Title | Status |
|---|---|---|
| [0001](0001-nextjs-postgresql-stack.md) | Next.js full-stack + PostgreSQL | Accepted (owner, 2026-12-01) |
| [0002](0002-ai-manual-mock-default.md) | AI grading limited to manual + mock modes in P0; automatic scores always need parent review | Accepted (derived from BRD/PRD constraints, 2026-12-01) |
| [0003](0003-parent-operated-gemini-gem.md) | Parent-operated Gemini Gem grading workspace | Superseded by 0004 |
| [0004](0004-student-self-check-gemini-skill.md) | Student self-check with the family's Gemini skill (popup, no iframe, no server calls, parent confirms score) | Accepted (owner, 2026-12-01) |
| [0005](0005-claude-api-grading-and-budget.md) | Automatic grading via Claude API (Sonnet 5.5 default) + AI Budget & Usage + parent e-mail + learning progress | Accepted (owner, 2026-12-02) |
