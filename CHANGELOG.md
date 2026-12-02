# Changelog

All notable changes are recorded here (Keep a Changelog format, semantic versioning).

## [Unreleased]
### Changed
- Submission lists (admin Duyệt bài, student Tiến bộ): the status column is replaced by **Điểm AI** (newest AI score; for the student only when the visibility setting allows), **Điểm phụ huynh** (score the parent confirmed or entered) and **Phụ huynh** (Đã chấm / Chưa chấm). Shared logic in `lib/submission-view.ts`.
- AI Budget: the API call log now sits beside "Đã dùng bao nhiêu trong tháng" (compact columns, scrollable).
### Added
- **Media management** (Admin → Quản lý ảnh, ADM-02): every uploaded photo/PDF with name, size, upload date, subject and submission; filters and sort; stats (stored, freed, free disk); delete one or many files with confirmation to free disk space — the submission, scores, feedback and progress are kept. Migration 0004.
### Changed
- AI Budget: the Anthropic Claude card is now one wide card (usage · key · model in one row, all limits in one row, switches + Save) instead of a tall column.
### Added (cont.)
- **AI Budget donut charts** (Admin → Ngân sách AI → "Đã dùng bao nhiêu trong tháng"): money used vs remaining of the monthly budget, and tokens used (input/output) vs remaining — the monthly token limit if set, otherwise remaining money converted at the measured price per token. Existing stats, daily chart and tables unchanged (AI-01; owner request 2026-12-02).
- **AI Budget & Usage Management** (Admin → Ngân sách AI): providers, selectable Claude model with prices, monthly/daily USD limits, per-student daily calls, max pages/tokens, effort, free API-key check, per-call log, breakdown by model/student/subject, 30-day chart, month-end forecast (AI-03, ADR-0005). Migration 0003.
- **Automatic grading via Claude API** (default Sonnet 5.5): budget reserved before each call, measured cost settled after, structured validated output, AI result pending parent review; refusals/errors handed to the parent (GRD-05).
- **Parent e-mail notification** when a submission is ready for review; parent e-mail + SMTP settings, test e-mail (NOTIFY-01).
- **Learning progress** per subject over each submission for parent ("Quá trình học tập") and student ("Tiến bộ") (REP-01 partial).
- AI disclosure to the student on the upload page when AI grading is on.
- Integration test against a local mock Anthropic server.
- Student "Chấm bài" self-check with the family's Gemini skill (GRD-04, ADR-0004): open Gemini in a docked window, copy page images and a `/skill` prompt (no answer key), paste the reply to see score and right/wrong steps; stored as `self_check` pending parent review. Parent enables it in Settings (confirmation), names the skill (default/per subject) and gets suggested skill content. Migration 0002.
- Parent import also accepts a raw Gemini reply with a ```json block.

### Fixed
- Settings: grading-mode radio labels no longer break into columns.

### Changed
- New setting "Cách trả kết quả AI cho con": A (child sees AI draft now, parent reviews later), B (auto-accept, confirmation required), C (parent first, default) — GRD-06.
- Submitting no longer requires a typed question: photo + subject is enough; the AI reads the question from the pages (owner 2026-12-02).
- Photos are downscaled in the browser before upload (≤1600 px long edge, JPEG 85 %), with size shown before → after.
- Settings synced with ADR-0005: grading mode shows the API readiness checklist (key, enabled, child-use approval, monthly limit) and links to AI Budget; "API AI" can only be selected when ready; "Local AI" disabled (not available); Gemini self-check moved to a collapsible optional section explaining it is separate from Claude grading; the student's "Chấm bài" menu and Gemini link are hidden while that option is off.
- UI redesign "Midnight Ocean": black/navy dark theme with ocean-blue accents, brand mark, nav icons, avatar, stat tiles, two-column login/setup/activate pages, compact mobile top bar.

### Added
- USDF 3.2 project structure: AGENTS.md (+ CLAUDE.md/GEMINI.md adapters), standards/, docs/ (PID…OPERATIONS, ADR-0001/0002, artifact register), management tracker and utilities.
- P0 web application (Next.js 16 + PostgreSQL): first-run admin setup, login/logout, invite/reset links, RBAC (AUTH-01); grades/subjects/curriculum versions/topic tree/resources/rubrics (CUR-01); multi-page upload + camera capture with rotate/crop/reorder/retake into private storage (SUB-01); assigned/ad-hoc submissions with clarification (GRD-01); async grading jobs with idempotent retry, manual + labelled mock modes (GRD-02); parent accept/override/import/clarify/regrade with full revision history and mastery evidence (GRD-03); assignments, due dates and daily/weekly goals (PLAN-01); SQL-derived dashboards (DASH-01); Vietnamese/English UI with persisted locale and AI response language (I18N-01); provider gating and monthly budgets with 60/80/90/100 % thresholds (AI-01, AI-02); audit log, per-student export and deletion (ADM-01).
- PostgreSQL setup/migration scripts; port selection starting at 3002.
- Unit tests (Vitest) for quotas, grading core, RBAC, file validation, password hashing, i18n completeness.
