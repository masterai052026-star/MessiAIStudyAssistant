# Standard — DOCUMENTATION (USDF 3.2 §3–4)

**Rules**
- Every doc starts with the header table: Purpose | Status (Draft/Approved/N/A) | Owner | Last updated | Requirement IDs | Open decisions.
- Requirement IDs: PRD IDs (`AUTH-01` …), business `BR-xx`, constraints `BC-xx`, SRS `FR-<AREA>-n` / `NFR-<AREA>-n`, decisions `D-xx`, risks `R-xxx`, tasks `T-xxx`, ADR `NNNN`.
- Unknown → `TBD (owner, YYYY-MM-DD)`; not applicable → `N/A — rationale`. Never mark Draft as Approved without owner confirmation.
- Patch only the affected docs in the same change as the code (USDF §13.1 triggers). Do not duplicate tracker data in docs; reference task IDs.
- Significant decisions → new ADR; never rewrite an accepted ADR.
- Language: documents in English for agent interoperability; UI copy in vi/en (`src/i18n`). Owner-facing summaries in Vietnamese.

**Verify:** header present in each `docs/*.md`; IDs referenced in SRS exist in PRD; `docs/ARTIFACT_REGISTER.md` lists every path.

**Exceptions:** Owner may approve a document as N/A with rationale recorded in the register.
