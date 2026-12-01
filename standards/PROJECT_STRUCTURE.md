# Standard — PROJECT_STRUCTURE (USDF 3.2 §2)

**Rules**
- Required paths (USDF §2) exist or are mapped in `docs/ARTIFACT_REGISTER.md`. Framework-native mapping: `src/` = Next.js app (`src/app`, `src/lib`, `src/components`, `src/i18n`); `db/migrations/` = schema; `tests/unit/` = Vitest; `scripts/` = tooling.
- Runtime data never inside tracked paths: `data/` (uploads), `.env`, `.next/`, `.venv/`, `node_modules/` are git-ignored.
- Requirement sources (PDF) live in `assets/requirements/` and are read-only.
- New top-level folders need an ARTIFACT_REGISTER row (purpose, applicability, owner).

**Verify:** `.venv/Scripts/python scripts/usdf_tools.py validate` (required paths + workbook); `git status --ignored` shows `data/`, `.env` ignored.

**Exceptions:** `config/`, `infra/`, `.github/` are N/A (see register) until hosting/Git host are chosen; adding them later needs a register update.
