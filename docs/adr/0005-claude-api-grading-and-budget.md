# ADR-0005 — Automatic grading via Claude API + AI Budget & Usage Management

- **Date:** 2026-12-02
- **Status:** Accepted (owner, 2026-12-02). Resolves D-04. Amends ADR-0002 (API mode is now integrated).
- **Deciders:** Project owner (parent/admin)

## Context
The owner wants uploaded homework sent directly to an LLM for grading, the cheapest acceptable provider for a 10-year-old, a detailed admin area to manage providers/models/limits/costs, parent e-mail notification, and per-subject learning progress. Machine: no discrete GPU (Intel Iris Xe, 32 GB RAM).

## Options considered (research 2026-12-02)
| Option | Child use | Cost | Verdict |
|---|---|---|---|
| Gemini API (incl. free tier) | **Prohibited**: "must be 18+", not usable in apps "likely to be accessed by individuals under the age of 18"; free tier data used to improve products, human review ([terms](https://aistudio.google.com/docs/terms)) | free/low | Rejected |
| OpenAI API | Under-13 personal data only with Zero Data Retention ([guidance](https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance)) — enterprise approval | low | Impractical |
| Local model (Ollama, CPU) | Data stays local | free | Too slow (~1–3 min/page) and weaker handwriting OCR on this machine; possible later |
| **Anthropic Claude API** | Allowed for organizations serving minors with safeguards: AI disclosure, content safeguards, monitoring, legal compliance ([guidelines](https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors)) | Sonnet 5.5 $2/$10 per MTok ≈ USD 0.02 per 2-page submission | **Chosen** |

## Decision
- Provider "Anthropic Claude" (`ai_providers.api_type='anthropic'`), default model **`claude-sonnet-5-5`** (owner choice); model selectable in Admin → AI Budget from a catalog (Sonnet 5.5, Haiku 5.5, Opus 5.5) whose prices follow the selection. Seeded **disabled + not approved**; enabling needs the confirmation tick, a monthly budget and `ANTHROPIC_API_KEY` in `.env`.
- Grading job (mode `api`): TX1 limits (pages/call, per-student daily calls, daily USD, monthly USD/token via `reserve` with worst-case cost) → API call outside any transaction (SDK `@anthropic-ai/sdk` 1.16.0, images/PDF as base64, JSON-schema structured output, effort low/medium/high, server-side refusal fallback `fallbacks: "default"`) → TX2 settle measured tokens × price, store `grading_results.source='ai'` **pending_review**. Refusal / invalid output / errors → no score; handed to the parent (`awaiting_review`) with the reason. Retries bounded (3).
- Safeguards for minors: only homework content sent (no names/ids); age-appropriate, hint-first system prompt that ignores instructions inside photos; output validated; AI disclosure to the student on the upload page and in results; the parent reviews every AI result before it counts (owner decision 2026-12-02: results stay parent-reviewed).
- Cost control in three layers: app limits (above) · Anthropic Console workspace monthly spend limit · prepaid credit (USD 4–5) with auto-reload off.
- Parent e-mail (`notify_on_submit`, `parent_email`; SMTP in `.env`) when a finished job leaves a submission awaiting review.
- Learning progress (Admin "Quá trình học tập" + student "Tiến bộ"): per-subject series of accepted scores, trends, step accuracy, common errors, weak topics, recent feedback.

## Consequences
- Small real cost per graded submission (measured in the AI Budget log). Key compromise risk mitigated by `.gitignore`, server-only use, workspace spend limit, prepaid balance.
- Grading quality must be benchmarked on parent-reviewed fixtures (T-013) before any auto-accept is considered.

## Amendment 2026-12-02 — result visibility (owner)
Setting `ai_result_visibility`: **C `parent_first`** (default, unchanged behaviour) · **A `show_pending`** (student sees the AI draft at once, labelled "not reviewed by parent"; counts only after acceptance) · **B `auto_accept`** (AI result with a score is accepted immediately with `reason='auto_accept'`, no reviewer, audited; unreadable work still goes to the parent; parent can override). Switching to B requires a confirmation tick; it relaxes the BRD success measure "benchmark before automatic scores" by explicit owner choice.

## Superseded by
—
