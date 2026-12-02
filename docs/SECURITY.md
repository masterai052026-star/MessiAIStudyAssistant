# SECURITY

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Threat model, trust boundaries, data classification, privacy and controls | Draft | Project owner (parent/admin) | 2026-12-01 | AUTH-01, SUB-01, AI-01, AI-02, ADM-01, NFR-SEC-* | D-03 HTTPS/hosting, D-04 AI provider, D-07 retention |

## Data classification
| Class | Examples | Handling |
|---|---|---|
| Child personal data (high) | homework photos, names, scores, mastery | private storage, authz on every read, never sent to unapproved AI, never in logs/tracker |
| Credentials (critical) | password hashes, session/invite tokens, DB password, provider keys | scrypt hashes; tokens stored as SHA-256; secrets only in `.env` (git-ignored); keys referenced by env-var name only |
| Configuration (low) | settings, curriculum | DB |

## Trust boundaries
Browser ↔ Next.js server (untrusted input) · server ↔ PostgreSQL (least-privilege role) · server ↔ filesystem (private dir) · server ↔ AI providers (none in P0; gated).

## Threats & controls
| Threat | Control |
|---|---|
| Cross-student access (IDOR) | `canAccessStudent` on every action/route; student queries filtered by own `student_id`; uniform 404 |
| Session theft / CSRF | httpOnly SameSite=Lax cookie, `secure` on HTTPS/production; Server Actions origin check; `sameOrigin()` on upload route; `X-Frame-Options: DENY` |
| Brute force | 5 failures / 15 min per username+IP |
| Malicious upload | magic-byte allow-list, size/page limits, random server-side names, outside `public/`, `nosniff`, sandbox CSP for images |
| XSS via AI/import output | structured JSON only, rendered as React text; no `dangerouslySetInnerHTML` anywhere |
| SQL injection | parameterized queries only; identifiers in `db-setup.mjs` validated by regex |
| Child data leakage to AI | provider must be enabled + `child_data_approved` (explicit confirmation tick); local/api not integrated in P0 |
| Unapproved AI spend | budget reservation before calls, stop at 100 %, paid without budget = stopped, no auto top-up |
| Secret exposure | `.env` never read by agents/printed; provider keys never stored in DB/UI |
| Open redirect | `safeBack()` allows only same-site relative paths |
| Arbitrary link / injection via skill name | Fixed URL `https://gemini.google.com/app`; skill names validated (letters, digits, space, - _ ., ≤60) |
| Child data to Google via Gemini skill (ADR-0004) | Off by default; parent enables with confirmation (supervised account); app sends nothing; privacy notice to student; each open audited; answer key never shown/sent to student |
| Student inflating own score | Self-check stored as `pending_review`; only parent-accepted results count (dashboards, mastery) |
| API key theft / misuse (ADR-0005) | Key only in `.env` (git-ignored, verified never committed); used server-side only; never shown in UI/logs (only "set/missing"); dedicated Anthropic workspace with monthly spend limit; prepaid balance with auto-reload off; rotate on suspicion |
| Runaway AI cost | Worst-case reservation before each call; monthly/daily USD limits; per-student daily calls; max pages and output tokens; jobs over limit go to manual grading |
| Child data to Anthropic | Only homework images/text; no names or ids; AI disclosure to student; results parent-reviewed; Anthropic guidelines for organizations serving minors |
| Prompt injection via homework photos | System prompt instructs to ignore instructions inside photos; JSON-schema output; server-side validation (bounds/schema) |
| SMTP credentials | Only in `.env` (Gmail App password, not the account password) |

## Privacy
Purpose limited to family learning. Export (JSON) and deletion (DB cascade + files) per student. Retention periods TBD (D-07). No analytics or third-party scripts.

## Dependencies
Runtime: next, react, react-dom, pg (pinned). `npm audit` reported 0 vulnerabilities at install (2026-12-01). Review on every upgrade.

## Logging & incident response
Audit log for security-relevant events (no secrets, no file contents). Incident: lock affected account (Students → Lock), rotate DB password (`db:setup` after removing `DATABASE_URL`, owner approval), review audit log, restore from backup (once configured).

## Known gaps
HTTPS not configured (camera on phones over LAN fails without it); no backups yet; RLS not used.

**Review 2026-12-02 (agent):** controls above verified in code (all 42 server actions + 4 API routes check authorization server-side; parameterised SQL; no raw HTML rendering; private storage with path-traversal guard; `npm audit --omit=dev` = 0 vulnerabilities). Open items before any internet exposure — login throttle bypass via forged `X-Forwarded-For` and in-memory counter (High when public), username timing, missing page CSP/HSTS, open redirect via `back`, sessions kept after password change, no API rate limit — tracked as **T-022**; details and fixes in [DEPLOYMENT.md → Pre-production checklist](DEPLOYMENT.md).
