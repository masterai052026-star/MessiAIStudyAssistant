# TESTING

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Test strategy, environments, cases linked to requirements, gates and recorded results | Draft | Project owner (parent/admin) | 2026-12-01 | All P0 | E2E tool choice (proposed Playwright), perf profile (D-06) |

## Strategy (risk-based)
| Level | Tool | Scope | Status |
|---|---|---|---|
| Unit | Vitest (`tests/unit`) | quota thresholds, grading-core, RBAC, file sniffing, password hashing, i18n parity | **Running** |
| Type/build | `tsc --noEmit`, `next build` | whole app | **Running** |
| Integration (DB) | Vitest + throwaway Postgres DB | grading state machine, accept/override/mastery, budget reservation concurrency, cascade delete | Planned (T-012) |
| E2E / UI | Playwright (proposed) | setup→invite→activate, scan→review→accept, cross-student 404s, language switch | Planned (T-012) |
| Accessibility | axe + keyboard pass | all pages, 320–1920 px, 200 % zoom | Planned (T-012) |
| Security | auth/authorization negatives, upload fuzzing, `npm audit` | | Planned (T-012) |
| Performance | page p95 ≤ 2 s on agreed profile | | Planned; profile TBD |
| AI evaluation | parent-reviewed grading fixtures | before any auto-scoring | Planned (T-013) |

## Environments & fixtures
Local only. Unit tests need no DB. Integration tests must use a separate database (never `smart_learning_ai`) with synthetic data only — never real child work.

## Traceability (unit)
| Test file | Requirements |
|---|---|
| `quota.test.ts` | AI-02 |
| `grading-core.test.ts` | GRD-01, GRD-02, AI-01 (import), FB-01 (no raw HTML) |
| `rbac-files.test.ts` | AUTH-01, SUB-01 |
| `i18n.test.ts` | I18N-01 |
| `gemini.test.ts` | GRD-04 (skill names, prompt without answer key, ```json reply parsing, step counts) |
| `llm.test.ts` | AI-03 (catalog, cost maths, forecast), GRD-05 (prompt has no personal data), REP-01 (trend, period) |
| `tests/integration/api-grading.test.ts` | GRD-05, AI-02, AI-03 — full pipeline on the real DB against a **local mock Anthropic server** (request shape, settle measured cost, pending AI result, invalid output → no score, per-student daily limit, budget stop). Synthetic data, auto-skips if real jobs are queued. |

## Quality gates
typecheck + unit tests + build must pass before a task can be In Review; Done additionally needs the planned integration/E2E evidence for that requirement or an owner-approved exception.

## Results log
Recorded per session in the tracker (Sessions sheet, *Build/Test Results*). Do not copy results here.

## Defect handling
Defect → task in tracker with requirement ID, severity, reproduction; blocking defects keep the task out of Done.
