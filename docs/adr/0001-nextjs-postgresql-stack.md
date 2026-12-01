# ADR-0001 — Next.js full-stack + PostgreSQL

- **Date:** 2026-12-01
- **Status:** Accepted
- **Deciders:** Project owner (parent/admin)

## Context
P0 needs authenticated web UI (vi/en, responsive, camera), file upload, async grading jobs, transactional review history and SQL-derived dashboards for one family, developed with Claude Code/Cursor.

## Alternatives
1. Next.js + SQLite (initially proposed; zero-ops file DB).
2. **Next.js + PostgreSQL** (owner request).
3. Separate SPA + API server (more moving parts).

## Decision
Next.js 16 App Router (TypeScript, React 19, Server Actions) with PostgreSQL via `pg`, raw SQL, forward-only checksummed SQL migrations; least-privilege role `slai_app` on database `smart_learning_ai`; dev server on port 3002.

## Rationale
Owner chose PostgreSQL (already installed locally). Postgres gives row locks (`SKIP LOCKED` job claim, budget reservation), partial unique indexes (one accepted result, one active curriculum), JSONB and mature backup tools. Single Next.js app keeps DB access server-side and minimizes dependencies.

## Consequences
- Requires a running Postgres service and one-time `npm run db:setup`.
- Grading worker runs in-process (single node); scaling needs a separate worker.
- No ORM: SQL lives in `src/lib` and actions; schema documented in `docs/DATABASE.md`.

## Superseded by
—
