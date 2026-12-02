# BRD — Business Requirements Document

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Business requirements with IDs (transcribed from BRD v1.0 PDF) | Draft — proposed baseline v1.0; not yet owner-approved as baseline | Project owner (parent/admin) | 2026-12-01 | BR-01…BR-06, BC-01…BC-04 | D-01, D-02 (PID) |

Source of truth: `assets/requirements/Smart_Learning_AI_BRD.pdf`. IDs below are added for traceability; wording follows the source.

## Business requirements
| ID | Requirement | Rationale | Priority | Measurable outcome / acceptance |
|---|---|---|---|---|
| BR-01 | Reduce manual grading effort via homework capture and grading by question and reasoning step | Parent time | High | Parent can review a submission end-to-end |
| BR-02 | Improve independent learning (schedule, practice, tutor) | Autonomy | High | Student can complete an independent practice session |
| BR-03 | Identify knowledge gaps, not merely scores (mastery, mistakes) | Learning value | High | All scores traceable to rubric and evidence |
| BR-04 | English as a dedicated learning area (vocabulary, grammar, listening, speaking, reading, writing) | Family priority | Medium (P1) | ENG-01/02 acceptance |
| BR-05 | Private, bilingual (vi/en) platform with private authentication | Child privacy | High | No unauthorized cross-student access |
| BR-06 | AI quota and cost management | Budget control | High | No unapproved AI charges |

## Stakeholders
Parent/admin owns accounts, curriculum, grading review and budget. Student submits work, practises, sees own progress. Initial deployment: one family; schema supports multiple students and grades; not public SaaS.

## Constraints
| ID | Constraint |
|---|---|
| BC-01 | Development with Claude Code and Cursor |
| BC-02 | Gemini Free Tier only for permitted adult development with synthetic data; no child-facing Gemini unless provider terms explicitly permit |
| BC-03 | Production AI must be approved for child use or run locally |
| BC-04 | No billing activation without approval |

Amendment (owner decision D-04, 2026-12-02, ADR-0005): BC-03 is satisfied by the Anthropic Claude API, whose usage policy allows products serving minors with safeguards (AI disclosure, content safeguards, monitoring). Billing activated by the owner with a prepaid USD 4–5 credit and spend limits.

Amendment (owner decision D-08, 2026-12-01, ADR-0004): BC-02 is relaxed for one use — the **student self-check** in the consumer Gemini app with the family's skill, only when the parent enables it in Settings and the child uses a supervised (Family Link) Google account. The app itself makes no Gemini calls; self-check results never count until the parent accepts them.

## Success measures (proposed)
Parent end-to-end review; independent student session; scores traceable to rubric and evidence; no unauthorized cross-student access; no unapproved AI charges; grading benchmarked against parent-reviewed fixtures before enabling automatic scores.

## Out of scope initially
Public registration, payments, school integrations, native mobile apps, official school grades, high-stakes assessment. Curriculum/book series and English proficiency baseline require owner confirmation (D-01, D-02).
