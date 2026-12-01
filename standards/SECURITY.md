# Standard — SECURITY (USDF 3.2 §7)

**Rules**
- Least privilege: app connects as `slai_app` (no superuser). Superuser URL only transiently for `db:setup`.
- Never read, print, log or commit `.env`, passwords, tokens or provider keys. Agents check for keys with `grep -c '^NAME='` (count only), never `cat`.
- Authorization at every trust boundary (actions, routes, file serving). Return 404 for foreign resources.
- Validate all input server-side (types, lengths, enums, magic bytes, URL schemes). Output via React text rendering only.
- AI: no child data to providers lacking `child_data_approved`; no paid calls without budget; treat model/import output as untrusted data; human (parent) approval for every score.
- Dependencies pinned; run `npm audit` on change; no install of unapproved packages.
- Audit security-relevant events; never include secrets or file contents in audit details.

**Verify:** unit RBAC/file tests; security negative tests (T-012); `npm audit`; `git status` shows no `.env`/`data/`.

**Exceptions:** only with owner approval and an entry in `docs/SECURITY.md` "Known gaps".
