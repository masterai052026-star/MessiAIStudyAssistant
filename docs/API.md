# API

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| HTTP routes and server-action contracts | Draft | Project owner (parent/admin) | 2026-12-01 | AUTH-01, SUB-01, GRD-02, ADM-01 | Public API versioning: N/A (internal only) |

All endpoints are same-origin, cookie-authenticated (`slai_session`), internal to the web app; no public API, so no versioning yet. Errors: JSON `{ "error": "<code>" }`. "Not found" and "not authorized for this student" both return **404**.

## Route handlers
| Method & path | Auth | Request | Responses |
|---|---|---|---|
| `POST /api/submissions` | student (own) or admin (linked `student_id`) | `multipart/form-data`: `pages` (1..max files), `assignment_id?`, `subject_id` (required if no assignment), `topic_id?`, `question_text?`, `student_answer_text?`, `answer_key?` (admin only), `student_id` (admin) | `201 {id, status: "queued"|"needs_clarification"}`; `400` `no_pages`, `too_many_pages`, `too_large`, `unsupported_type`, `empty`, `subject_required`, `subject_invalid`, `topic_invalid`, `invalid_form`; `401 unauthenticated`; `403 forbidden`, `bad_origin`; `404 assignment_not_found`; `500 server_error` (no partial data kept) |
| `GET /api/files/{pageId}` | owner student or linked admin | — | `200` file bytes (`Cache-Control: private, no-store`, `nosniff`; images with sandbox CSP); `401`; `404` |
| `GET /api/submissions/{id}/status` | owner/linked | — | `200 {status, job:{status, attempts, error?(admin only)}, updated_at}`; `404` |
| `GET /api/students/{id}/export` | linked admin | — | `200` JSON attachment `smart-learning-ai/export/v1`; `403`; `404` |

**CSRF:** `POST /api/submissions` requires `Origin` host = request host. Server Actions use Next.js built-in origin checks.

## Server actions (form posts)
| Action | File | Role |
|---|---|---|
| login, logout, setupAdmin, activate, changePassword, setLocale, setAiLanguage | `src/app/actions/account.ts` | any / per action |
| createStudent, resetLink, toggleStudentActive, deleteStudent, add/set curriculum items, create/update/delete assignment, add/toggle goal, setAiMode, setUploadLimits, add/updateProvider | `src/app/actions/admin.ts` | admin (+ linked student checks) |
| accept, override, import (accepts raw Gemini reply with ```json block), clarify, regrade, retry | `src/app/actions/review.ts` | admin, linked student |
| setStudentGemini (enable + confirmation, skill names default/per subject, trigger `/` or `@`) | `src/app/actions/admin.ts` | admin |
| updateProvider (model from catalog, monthly/daily USD, per-student calls, pages, tokens, effort, enable/approve + confirmation), checkProviderKey (free models.retrieve), setNotify, sendTestEmail | `src/app/actions/admin.ts` | admin |
| completeTask | `src/app/actions/student.ts` | student, own task |
| selfCheck (paste Gemini reply → `self_check` pending result), logStudentGeminiOpen | `src/app/actions/student.ts` | student, own submission |
Results are signalled by redirect query `?ok=<code>` / `?error=<code>` (translated in `src/i18n/messages.ts`).

## Manual import schema (AI-01)
```json
{ "score": 8, "extracted_answer": "string|null", "steps": [{"description": "string", "correct": true, "evidence": "page 1"}],
  "error_type": "string|null", "explanation": "string|null", "suggested_exercise": "string|null", "evidence_page": 1 }
```
`score` must be within 0…rubric max; ≤50 steps; strings trimmed to 4000 chars; stored as JSONB and rendered as text.

## Rate limits
**Outbound (ADR-0005):** `POST https://api.anthropic.com/v1/messages` via `@anthropic-ai/sdk` 1.16.0 (Bearer key from `ANTHROPIC_API_KEY`, beta `server-side-fallback-2026-07-01`, JSON-schema output); SMTP for parent e-mail.

Login: 5 failures / 15 min per username+IP (in-process). Other endpoints: none yet (single family, local) — revisit with hosting (D-03).
