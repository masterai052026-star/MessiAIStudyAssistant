# Standard — CODING (USDF 3.2 §6)

**Rules**
- TypeScript strict; no `any` unless justified. Import via `@/…`.
- Pure logic in `src/lib/*-core.ts` / `quota.ts` / `rbac.ts` (unit-testable, no I/O); I/O in services (`grading.ts`, `ai.ts`, `auth.ts`).
- SQL: parameterized only (`$1…`); multi-statement writes in `tx()`; lock rows you decide on (`FOR UPDATE`).
- Authorization in every server action and route handler (`requireUser`, `assertStudentAccess`, or `student_id = $own` in SQL). Layouts are not a security boundary.
- `"use server"` files export only async functions; constants live in `src/lib`.
- Never call `redirect()` inside try/catch or `tx()`.
- User-visible text only through `t("key")`; add the key to both `vi` and `en` (type-enforced).
- Never use `dangerouslySetInnerHTML`; render AI/import content as text.
- Errors: throw `Error("<code>")` for domain errors, map to flash codes; never leak stack traces to users.
- Naming: camelCase TS, snake_case SQL, kebab-case files except React components (PascalCase).

**Verify:** `npm run typecheck`; `tests/unit/i18n.test.ts`; `grep -r dangerouslySetInnerHTML src` returns nothing.

**Exceptions:** documented inline with a comment and in the task evidence.
