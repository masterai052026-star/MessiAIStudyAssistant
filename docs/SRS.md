# SRS — Software Requirements Specification

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Testable functional/non-functional requirements and traceability | Draft | Project owner (parent/admin) | 2026-12-01 | FR-*, NFR-* (map to PRD IDs) | NFR targets need owner confirmation (D-06) |

## Functional requirements
| ID | PRD | Specification | Implementation | Tests |
|---|---|---|---|---|
| FR-AUTH-1 | AUTH-01 | Username + scrypt-hashed password; session token (32 random bytes) stored as SHA-256 in `auth_sessions`, httpOnly SameSite=Lax cookie, 14-day expiry | `src/lib/auth.ts`, `src/lib/crypto.ts` | `rbac-files.test.ts` (hashing) |
| FR-AUTH-2 | AUTH-01 | First admin via `/setup` only while no admin exists (advisory-locked) | `actions/account.ts#setupAdminAction` | E2E TBD (T-012) |
| FR-AUTH-3 | AUTH-01 | Invite (72 h) / reset (24 h) single-use tokens; issuing invalidates earlier tokens; setting a password ends sessions | `issueToken`, `activateAction` | E2E TBD |
| FR-AUTH-4 | AUTH-01 | Every action/route checks role and `canAccessStudent`; student queries filter by own `student_id` | `src/lib/rbac.ts`, all actions/routes | `rbac-files.test.ts` |
| FR-AUTH-5 | AUTH-01 | Login throttle: 5 failures / 15 min per username+IP | `loginBlocked` | E2E TBD |
| FR-CUR-1 | CUR-01 | Grades, subjects (unique per grade), curriculum versions (≤1 active/subject), topic tree, resources (http/https), rubrics (criteria JSON, max = sum) | `actions/admin.ts`, migration 0001 | DB constraints; E2E TBD |
| FR-SUB-1 | SUB-01 | 1…`max_pages` (default 10) files, each ≤ `max_upload_mb` (default 10); type by magic bytes JPG/PNG/PDF; all validated before any write; files in private storage | `api/submissions/route.ts`, `lib/files.ts`, `lib/storage.ts` | `rbac-files.test.ts` |
| FR-SUB-2 | SUB-01 | Client: camera (getUserMedia), denied → message + upload; rotate 90°, crop per side ≤40 %, reorder, retake, remove | `components/ScanForm.tsx` | Manual/E2E TBD |
| FR-GRD-1 | GRD-01 | Every upload with ≥1 valid page + subject is queued (question optional since 2026-12-02); `needs_clarification` only when the parent requests it | `api/submissions` | browser test 2026-12-02 |
| FR-SUB-3 | SUB-01 | Client downscales photos to ≤1600 px long edge, JPEG 85 %, after rotate/crop; shows size before → after; size limit applies to the uploaded (compressed) file | `lib/image-size.ts`, `ScanForm.tsx` | `image-size.test.ts`, browser test |
| FR-GRD-2 | GRD-02 | Jobs with unique idempotency key; claim with `FOR UPDATE SKIP LOCKED`; max 3 attempts; running > 120 s requeued; retry reuses key | `lib/grading.ts` | Integration TBD |
| FR-GRD-3 | GRD-02 | Mock draft: no answer → score null; no key → provisional; comparable → full/0 within bounds; always `pending_review` | `draftFromAvailableData` | `grading-core.test.ts` |
| FR-GRD-4 | GRD-03 | Accept / override / import create or promote one accepted revision (partial unique index), supersede previous, record reviewer/reason/time; rebuild mastery evidence for that submission | `acceptResult`, `overrideResult` | Integration TBD |
| FR-PLAN-1 | PLAN-01 | Assignments with due date/status/minutes; goals daily/weekly with progress = tasks done in current day/ISO week | `admin/plans`, `student/schedule` | E2E TBD |
| FR-DASH-1 | DASH-01 | Metrics are SQL aggregates over accepted results and assignments | `lib/queries.ts` | Reconciliation test TBD |
| FR-I18N-1 | I18N-01 | `vi` default; `en` typed against `vi`; locale in user record + cookie; AI language vi/en/both stored per user | `src/i18n/*` | `i18n.test.ts` |
| FR-AI-1 | AI-01 | Modes manual/mock/local/api; provider must be enabled + child_data_approved; local/api integration returns `provider_integration_not_implemented` | `lib/ai.ts` | `quota.test.ts` (partial) |
| FR-AI-2 | AI-02 | Reserve (row lock) before call, settle/release after; thresholds per `lib/quota.ts`; paid w/o budget = stopped | `lib/quota.ts`, `lib/ai.ts` | `quota.test.ts` |
| FR-ADM-1 | ADM-01 | Audit log of auth, curriculum, assignment, grading, settings, export, delete events; secrets stored only as env-var names | `lib/audit.ts` | E2E TBD |
| FR-ADM-3 | ADM-02 | `/admin/media`: stats (stored files, size, freed, free disk), GET filters (subject, type, older than 30/90/180/365 days, sort, live/deleted), 60 per page; `deleteMediaAction` (ids or single, ≤500, linked students only, skips queued/grading inside the transaction, marks rows deleted then unlinks files, audit `media.delete`) | `app/admin/media`, `lib/media.ts`, `actions/admin.ts` | unit `media.test.ts`; integration `files_deleted`; browser 22/22 |
| FR-ADM-2 | ADM-01 | Export JSON per student; delete requires typing username; cascades DB rows then deletes files | `api/students/[id]/export`, `deleteStudentAction` | E2E TBD |

## Non-functional requirements
| ID | Requirement | Status |
|---|---|---|
| NFR-PERF-1 | p95 normal page load ≤ 2 s on a defined broadband profile (proposed) | Not measured; profile TBD (owner) |
| NFR-PERF-2 | AI job status visible within 2 s (status polling every 2 s; worker kicked on enqueue) | Implemented; not measured |
| NFR-SEC-1 | HTTPS in production, secure cookies, private storage, rate limit, audit, backup/restore | Partial: HTTPS/backup TBD (D-03) |
| NFR-SEC-2 | Authorization at DB-query level for every student-scoped read | Implemented |
| NFR-A11Y-1 | WCAG 2.2 AA, keyboard, 320–1920 px, zoom | Designed; audit TBD (T-012) |
| NFR-I18N-1 | No missing keys or clipping | Keys enforced by tests; clipping check TBD |
| NFR-REL-1 | Bounded retries/timeouts, idempotent retry | Implemented |
| NFR-DATA-1 | Forward-only checksummed migrations | Implemented (`scripts/db-migrate.mjs`) |

## Error behaviour
Server actions redirect with `?error=<code>`; codes map to translated messages (`err.*`). API returns JSON `{error:<code>}` with 4xx/5xx. Unknown codes show a generic message. "Not yours" and "missing" both return 404.

## Data rules
See `docs/DATABASE.md`: CHECK constraints on enums, score bounds, one accepted result per submission, one active curriculum version per subject.
