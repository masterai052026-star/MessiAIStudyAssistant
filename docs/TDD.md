# TDD — Technical Design Document

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Module design, state machines, algorithms, error handling | Draft | Project owner (parent/admin) | 2026-12-01 | AUTH-01, SUB-01, GRD-01..03, AI-01/02, DASH-01 | — |

## Modules
| Module | Interface | Notes |
|---|---|---|
| `lib/db.ts` | `all/one/exec(sql, params, client?)`, `tx(fn)`, `getSetting/setSetting` | Pool (max 10); NUMERIC→number, DATE→string |
| `lib/auth.ts` | `createSession`, `currentUser`, `requireUser(role)`, `assertStudentAccess`, `issueToken` | Redirects only in pages/actions |
| `lib/rbac.ts` | `canAccessStudent(actor, id)`, `canAdminister` | Pure |
| `lib/grading-core.ts` | `needsClarification`, `parseNumber`, `answersMatch`, `draftFromAvailableData`, `validateImport` | Pure, unit-tested |
| `lib/grading.ts` | `enqueue`, `processOne`, `retryJob`, `acceptResult`, `overrideResult`, `requestClarification`, `regrade`, `startWorker/kickWorker` | All writes in transactions |
| `lib/quota.ts` / `lib/ai.ts` | `budgetLevel`, `canReserve` / `reserve`, `settle`, `release`, `providerBlockReason` | Row lock on provider during reserve |

## State machines
**Submission:** `needs_clarification` | `queued` → `grading`* → `awaiting_review` → `accepted`; `failed` (blocked provider, budget, 3 attempts). Clarification → `needs_clarification`. Regrade → `queued` (unless accepted, which stays accepted until a new accept).
\* `grading` is reserved for real providers; manual/mock finish within one transaction.

**Grading result:** `pending_review` → `accepted` | `rejected` | `superseded`; `accepted` → `superseded` when a newer revision is accepted. Revisions are append-only (`UNIQUE(submission_id, revision)`), at most one accepted (partial unique index).

**Job:** `queued` → `running` → `done` | `failed`; `running` older than 120 s → `queued` (or `failed` after 3 attempts); `failed` → `queued` via retry (same idempotency key).

## Algorithms
- **Answer comparison:** numeric when both parse (Vietnamese `1.234,5`, `3,5`, fractions `a/b`), tolerance 1e-9; else NFC lower-case whitespace-collapsed string equality.
- **Budget level:** ratio = max(tokens/limitTokens, cost/limitCost) over settled + reserved usage in the current UTC month; ≥0.6 warn60, ≥0.8 warn80, ≥0.9 restricted90, ≥1 stopped100; paid without any limit → stopped100.
- **Mastery:** per submission with topic and accepted numeric score, one evidence row `score/max*100`; topic mastery = AVG over evidence; rebuilt on every accept/override, so a regrade replaces evidence.
- **Goals progress:** tasks completed since `date_trunc('day'|'week', now())`.

## Error handling
Domain errors thrown as `Error(code)` and mapped to flash codes; unknown errors → generic. Upload writes files first, then the DB transaction; on failure written files are deleted. Student deletion: DB cascade in a transaction, then files; file deletion failures are audited.

## Concurrency
Job claim: `UPDATE … WHERE id = (SELECT … FOR UPDATE SKIP LOCKED LIMIT 1)`. First-admin setup: `pg_advisory_xact_lock`. Migrations: `pg_advisory_lock`. Worker re-entrancy guard per process.

## Implementation plan & tests
Tasks T-003…T-011 (tracker). Unit tests in `tests/unit/`; integration/E2E plan in `docs/TESTING.md` (T-012).
