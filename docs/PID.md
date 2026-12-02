# PID — Project Initiation Document

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Business case, scope, governance and plan for Smart Learning AI | Draft | Project owner (parent/admin) | 2026-12-01 | BR-01…BR-06, all PRD IDs | D-01…D-06 below |

## Business case
A Grade 5 student in Vietnam does paper homework that the parent grades by hand. The platform reduces manual grading effort, supports independent learning and finds knowledge gaps (not just scores). English is a dedicated learning area. Source: `assets/requirements/Smart_Learning_AI_BRD.pdf`, `Smart_Learning_AI_PRD.pdf` (v1.0, proposed baseline).

## Objectives
1. Parent can review a homework submission end-to-end (capture → grade → accept).
2. Student can complete an independent practice/assignment session.
3. Every score is traceable to a rubric and evidence; only accepted results count.
4. No cross-student data access; no unapproved AI charges.

## Scope
**In (all PRD scope retained):** P0 foundation/MVP (AUTH-01, CUR-01, SUB-01, GRD-01..03, PLAN-01, DASH-01, I18N-01, AI-01, AI-02, ADM-01); P1 (FB-01, ENG-01/02, TUT-01, LRN-01, REP-01); P2 (MOT-01).
**Release 0.1 (this phase, approved 2026-12-01):** P0 with AI in *manual* (default) and *mock* modes only. P1/P2 screens show an honest "planned" notice.
**Out initially:** public registration, payments, school integrations, native mobile apps, official grades, high-stakes assessment.

## Stakeholders
| Role | Responsibility |
|---|---|
| Parent/admin (project owner) | Accounts, curriculum, grading review, budget, approvals |
| Student | Submits work, practises, sees own progress |
| AI agents (Claude Code, Cursor) | Implementation under AGENTS.md; no approvals |

## Governance
Owner approves scope, architecture, paid services, production hosting and destructive actions (AGENTS.md approval gates). Progress tracked in `management/Project_Progress.xlsx`.

## Milestones
| ID | Milestone | Status |
|---|---|---|
| M0 | USDF initialization + P0 implementation (code) | In progress 2026-12-01 |
| M1 | P0 verification: E2E/a11y/security tests, DB live, grading fixtures | Not started |
| M2 | P1 release (feedback, English, tutor, mastery, reports) | Not started |
| M3 | P2 (motivation) | Not started |
Baseline dates: TBD (owner, 2026-12-08) — no dates are committed until the owner sets them.

## Budget / resources
Development with Claude Code and Cursor. Hosting: local machine (PostgreSQL 19 service already installed). AI: no paid provider; Gemini Free Tier only for adult development with synthetic data, never child-facing unless terms permit (BRD constraint).

## Key risks
See Risks sheet in `management/Project_Progress.xlsx` (R-001…R-007): child data to unapproved AI, grading inaccuracy, AI cost, camera needs HTTPS on mobile, no backup yet, curriculum unconfirmed, single-process worker/throttle.

## Success metrics
BRD success measures (above). Automatic scores stay pending parent review until benchmarked against parent-reviewed fixtures (T-013).

## Open decisions
| ID | Decision | Owner | Resolve by |
|---|---|---|---|
| D-01 | Curriculum/book series for Grade 5 | Parent | TBD (owner, 2026-12-15) |
| D-02 | English proficiency baseline | Parent | TBD (owner, 2026-12-15) |
| D-03 | Hosting beyond localhost, HTTPS for mobile camera | Parent | TBD (owner, 2026-12-15) |
| D-04 | Approved AI provider for child data — **Decided 2026-12-02: Anthropic Claude API, model Sonnet 5.5 (selectable), prepaid USD 4–5, monthly limit; results parent-reviewed** (ADR-0005) | Parent | Resolved |
| D-05 | Git host / CI — Git host decided: GitHub (2026-12-01); CI still TBD | Parent | TBD (owner, 2026-12-15) |
| D-06 | Baseline milestone dates and project time zone (assumed Asia/Ho_Chi_Minh) | Parent | TBD (owner, 2026-12-08) |
| D-07 | Retention period for audit logs and backups | Parent | TBD (owner, 2026-12-15) |
| D-08 | Student uses Gemini (skill) with real homework — **Decided 2026-12-01 by owner: allowed** with a supervised Family Link account; enabled via Settings confirmation tick (audited). ADR-0004 | Parent | Resolved |
