# Standard — TESTING (USDF 3.2 §7)

**Rules**
- Define risk-based tests before implementing a requirement; link test files to requirement IDs (`docs/TESTING.md` traceability table).
- Mandatory types for this project (PRD NFR): unit, integration, E2E, UI, security, performance, accessibility, localization, AI evaluation.
- Always test failure paths: unauthenticated, other student's IDs (expect 404), invalid files, score bounds, budget thresholds, retries.
- Test data is synthetic. Never use real homework photos or child names in fixtures. Integration tests use a separate database.
- Record pass/fail/not-run with command and date in the tracker. A test file existing is not evidence that it passed.

**Verify:** `npm test` (unit), `npm run typecheck`, `npm run build`; planned suites per `docs/TESTING.md`.

**Exceptions:** a skipped required gate blocks Done unless the owner approves an exception with residual risk.
