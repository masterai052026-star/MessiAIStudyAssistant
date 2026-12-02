# BA — Business Analysis

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Current vs target process, actors, rules, gaps | Draft | Project owner (parent/admin) | 2026-12-01 | BR-01…BR-06 | D-01, D-02, D-04 (PID) |

## Actors
- **Parent/admin** — creates accounts, curriculum, assignments; reviews and accepts grades; controls AI providers and budget.
- **Student** (Grade 5) — submits homework photos/PDFs, completes tasks, views own progress.

## Current process (as-is)
1. Student does paper homework. 2. Parent checks each answer by hand. 3. Mistakes are explained verbally; no record of recurring gaps. 4. Scores are not tracked by topic.
**Pain points:** grading time; no history of misconceptions; hard to see weak topics; English practice unstructured.

## Target process (to-be, P0)
1. Parent sets curriculum (subjects → versions → topics) and rubrics; assigns tasks with optional question/answer key and due date.
2. Student photographs or uploads pages (camera or file), adds question if not assigned, submits.
3. System validates files, queues async grading. In *manual* mode the parent grades; in *mock* mode a labelled draft is produced.
4. Parent reviews evidence, accepts/overrides (reason recorded) or requests clarification; regrade possible.
5. Only accepted results update dashboard metrics and topic mastery evidence.

## Business rules
| ID | Rule | Source |
|---|---|---|
| RULE-01 | Question text is optional (owner 2026-12-02); illegible work → no score, parent grades or requests clarification; never invent text or score | GRD-01 |
| RULE-02 | Score must lie within rubric bounds (default 10 when no rubric) | GRD-02 |
| RULE-03 | Uncertain/automatic results → pending parent review | GRD-02, Release gate |
| RULE-04 | Overrides keep original result, revision, reviewer, reason, timestamps | GRD-03 |
| RULE-05 | Only accepted results count; pending/superseded never | GRD-03, Grading workflow |
| RULE-06 | Student sees only own data; parent only linked students | AUTH-01 |
| RULE-07 | No paid AI by default; unapproved providers blocked for child data | AI-01 |
| RULE-08 | Warn 60/80%, restrict 90%, stop 100%; no auto top-up | AI-02 |
| RULE-09 | Deletion removes stored files and derived records | ADM-01 |

## Assumptions
- One family, one parent account initially; schema supports more students/grades/parents (parent_students link table).
- Grade 5 subject list from PRD CUR-01 is seeded; topics are entered by the parent (book series TBD, D-01).
- Local network use first; camera works on localhost; mobile camera over LAN needs HTTPS (D-03).

## Gaps and options
| Gap | Options | Recommendation |
|---|---|---|
| No approved child-safe AI provider | (a) manual only, (b) local model, (c) API provider with child-use terms | Start (a); evaluate (b) for P1 (D-04) |
| No grading benchmark | Build parent-reviewed fixture set | T-013 before enabling auto-accept |
| Curriculum unknown | Owner confirms series | D-01 |
