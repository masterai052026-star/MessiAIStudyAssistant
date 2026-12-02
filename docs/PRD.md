# PRD — Product Requirements Document

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Personas, journeys, features, priorities and release scope | Draft — proposed baseline v1.0 | Project owner (parent/admin) | 2026-12-01 | AUTH-01 … MOT-01 | D-01…D-04 (PID) |

Source: `assets/requirements/Smart_Learning_AI_PRD.pdf`. P0 = foundation/MVP, P1 = subsequent release, P2 = enhancement. All scope retained.

## Personas
- **Parent (admin)** — busy, Vietnamese-first, wants accurate grading with control over AI and cost.
- **Student (Grade 5)** — 10–11 years old; needs simple, encouraging, bilingual UI; uses laptop or phone camera.

## Key journeys (P0)
1. *First run:* parent opens `/setup`, creates admin → adds student → shares one-time invite link → student sets password.
2. *Homework:* student opens **Scan Homework**, picks assignment (or subject/topic + types question), captures/uploads pages, rotates/crops/reorders, submits → sees status → sees score once accepted.
3. *Review:* parent opens **Review**, views pages + question + key + draft, accepts / grades manually with reason / imports JSON / requests clarification / regrades.
4. *Plan:* parent assigns tasks with due dates and daily/weekly goals; student marks tasks done with minutes.
5. *Monitor:* dashboards show SQL-derived metrics from accepted records; AI Usage shows budget level.

## Functional requirements
| ID | Pri | Requirement | Acceptance criteria | Release 0.1 status |
|---|---|---|---|---|
| AUTH-01 | P0 | Admin and student accounts, invite/reset/logout, RBAC | Student cannot read/mutate another student's data or admin settings; parent restricted to linked students | Implemented (In Review) |
| CUR-01 | P0 | Grade, subject, curriculum version, topic hierarchy, resources, rubrics | Admin manages Grade 5 Math, Vietnamese, English, Science, History/Geography, IT and adds subjects; no hardcoded grade | Implemented (In Review) |
| SUB-01 | P0 | Upload JPG/PNG/PDF and camera capture via HTTPS, preview, rotate/crop, reorder, retake | Multi-page persists in private storage; denied camera offers upload; unsupported/oversized rejected | Implemented (In Review) |
| GRD-01 | P0 | Assigned or ad-hoc homework with question text and optional answer key | **Changed by owner 2026-12-02:** photo + subject is enough, question text optional (grader reads it from the pages); illegible work → no score, handed to parent / clarification; no invented text or score | Implemented (In Review) |
| GRD-02 | P0 | Async grading, extracted answers, per-step evidence, rubric scores, alternate methods | Job status visible; retry idempotent; score within bounds; uncertain → parent review | Implemented with manual/mock modes (In Review) |
| GRD-03 | P0 | Parent review, override and regrade | Preserve original, revision, reviewer, reason, timestamps; only accepted updates mastery | Implemented (In Review) |
| FB-01 | P1 | Age-appropriate explanations, SVG diagrams, practice recommendations | Exact misconception and topic; safe rendered illustrations; no raw AI HTML | Planned (text fields only now) |
| ENG-01 | P1 | Vocabulary flashcards, grammar, reading, writing | Save attempts/mistakes; writing feedback explains grammar/spelling | Planned — design approved for review 2026-12-02 (T-025): Claude answer card with IPA, two ways of saying, tip, mini quiz, word book; parent settings + history |
| ENG-02 | P1 | Listening, speaking recording, pronunciation feedback | Playback, mic permission, transcript correction; transcription ≠ validated assessment | Planned |
| TUT-01 | P1 | AI tutor text/image, optional voice | Hint-first, age-appropriate, no direct answer by default; safety filters; parent escalation | Planned |
| LRN-01 | P1 | Mastery map, mistake notebook, adaptive practice, spaced review | Topic score + evidence count visible; repeat errors create review tasks; accepted regrade replaces evidence | Partial: topic mastery + evidence count + regrade replacement done; rest planned |
| PLAN-01 | P0 | Parent assigns tasks, due dates, daily/weekly goals | Student sees own tasks and completion; parent edits schedule | Implemented (In Review) |
| DASH-01 | P0 | Scores, study time, completed tasks, subject/topic trends | SQL-derived metrics reconcile with accepted records; no AI | Implemented (In Review) |
| REP-01 | P1 | Weekly reports, recommendations, export | Period-filtered report with evidence | Partial (2026-12-02): "Quá trình học tập" per subject with period filter, trends, step accuracy, common errors, weak topics, recent feedback; export via ADM-01 |
| AI-03 | P0 (owner request 2026-12-02) | AI Budget & Usage Management: providers, selectable model, prices, monthly/daily USD limits, per-student daily calls, max pages/tokens, effort, key check, per-call log, breakdowns, forecast | Reserve before call; stop at limits; never auto top-up; key never displayed | Implemented (In Review) |
| GRD-05 | P0 (owner request 2026-12-02) | Automatic grading of uploads via Claude API | Structured validated output; no invented score; pending parent review; refusal/errors handed to parent | Implemented (In Review) |
| GRD-06 | P0 (owner request 2026-12-02) | Choose how AI results reach the student: A show now / B auto-accept / C parent first | A: labelled draft, counts after acceptance; B: confirmation required, audited, unreadable → parent, overridable; C default | Implemented (In Review) |
| NOTIFY-01 | P0 (owner request 2026-12-02) | E-mail the parent when a submission is ready for review | Configurable parent e-mail + toggle; SMTP secrets in .env; test e-mail | Implemented (In Review) |
| I18N-01 | P0 | Full vi/en UI, independent AI response language vi/en/both | All screens, errors, notifications, navigation translated; locale persisted; no missing keys | Implemented (In Review) |
| AI-01 | P0 | Mock/manual/local/approved API modes, routing, structured responses | No paid calls by default; unapproved provider blocked for child data; manual import validated | Implemented; local/API integration not built (blocked by design) |
| AI-02 | P0 | Quota, token, cost dashboard, budget enforcement | Per-model limits; reserve before calls; warn 60/80, restrict 90, stop 100; no auto top-up | Implemented (In Review) |
| ADM-01 | P0 | Admin audit, provider configuration, data export/deletion | Secrets never exposed; deletion includes files and derived records | Implemented (In Review) |
| ADM-02 | P1 | Media management (owner request 2026-12-02): list uploaded photos/PDFs with name, size, upload date, submission; filter/sort; delete one or many files to free disk space | Submission, scores, feedback and evidence kept; files of submissions being graded cannot be deleted; confirmation; audited; deleted file URL → 410; AI regrade of a submission without files goes to the parent (`files_deleted`) | Implemented (In Review). Video uploads are not supported yet |
| MOT-01 | P2 | Achievements and positive motivation | No public ranking or punitive streaks | Planned |
| GRD-04 | P0 (owner request 2026-12-01) | Student "Chấm bài" self-check: own submissions, open Gemini (family skill via `/skill` prompt) in a docked window, copy page images/prompt, paste reply to see score and right/wrong steps | Disabled until parent enables (confirmation); answer key never shown/sent; reply validated (bounds, schema); stored as `self_check` pending review; counts only after parent accepts; opens audited; no server-side Gemini calls (ADR-0004) | Implemented (In Review) |

## UX
Student: Dashboard, Schedule, Scan Homework, Grading (Chấm bài — self-check with Gemini), Subjects, English, Tutor, Practice, Mistakes, Progress, Profile. Admin: Dashboard, Students, Curriculum, Assignments, Review, Plans, Reports, AI Usage, Settings, Audit. Vietnamese default; English switch everywhere. Responsive, keyboard accessible, WCAG 2.2 AA target, 320–1920 px and zoom. Details: `docs/UI_UX.md`.

## Grading workflow
Capture → validate → queue → extract question/answer → rubric evaluation → deterministic checks → parent review if uncertain → accepted score → mastery evidence → targeted practice. Never count pending or superseded results. No-answer-key mode is provisional. Feedback: evidence page/region, correct steps, error type, explanation, suggested exercise, confidence indicator (not a calibrated probability).

## Edge cases
Camera denied/unavailable → upload still works · file > limit or wrong type → rejected before storage · zero pages → rejected · student tries another student's submission/file → 404 · regrade while accepted result exists → accepted stays valid until a new one is accepted · deleting a topic with accepted evidence → refused · paid provider without budget → stopped.

## Release gate
Production child-facing AI stays disabled until provider eligibility, privacy, safety, quality and cost tests pass. Manual review and deterministic features remain available.
