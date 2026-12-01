# Changelog

All notable changes are recorded here (Keep a Changelog format, semantic versioning).

## [Unreleased]
### Changed
- UI redesign "Midnight Ocean": black/navy dark theme with ocean-blue accents, brand mark, nav icons, avatar, stat tiles, two-column login/setup/activate pages, compact mobile top bar.

### Added
- USDF 3.2 project structure: AGENTS.md (+ CLAUDE.md/GEMINI.md adapters), standards/, docs/ (PID…OPERATIONS, ADR-0001/0002, artifact register), management tracker and utilities.
- P0 web application (Next.js 16 + PostgreSQL): first-run admin setup, login/logout, invite/reset links, RBAC (AUTH-01); grades/subjects/curriculum versions/topic tree/resources/rubrics (CUR-01); multi-page upload + camera capture with rotate/crop/reorder/retake into private storage (SUB-01); assigned/ad-hoc submissions with clarification (GRD-01); async grading jobs with idempotent retry, manual + labelled mock modes (GRD-02); parent accept/override/import/clarify/regrade with full revision history and mastery evidence (GRD-03); assignments, due dates and daily/weekly goals (PLAN-01); SQL-derived dashboards (DASH-01); Vietnamese/English UI with persisted locale and AI response language (I18N-01); provider gating and monthly budgets with 60/80/90/100 % thresholds (AI-01, AI-02); audit log, per-student export and deletion (ADM-01).
- PostgreSQL setup/migration scripts; port selection starting at 3002.
- Unit tests (Vitest) for quotas, grading core, RBAC, file validation, password hashing, i18n completeness.
