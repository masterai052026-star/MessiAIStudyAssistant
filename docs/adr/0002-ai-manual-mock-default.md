# ADR-0002 — AI grading limited to manual + mock in P0

- **Date:** 2026-12-01
- **Status:** Accepted (derived directly from BRD constraints BC-02…BC-04 and PRD AI-01/Release gate; owner approved P0 scope with "AI in mock/manual mode")
- **Deciders:** Project owner (parent/admin)

## Context
No AI provider has been approved for child data; Gemini Free Tier is only allowed for adult development with synthetic data; no billing without approval; automatic scores must be benchmarked before use.

## Alternatives
1. Integrate a cloud vision/LLM API now (blocked by BC-02/BC-03).
2. Integrate a local model now (no model chosen; quality unknown).
3. **Manual (default) + clearly-labelled mock mode; local/api modes exist as gated configuration only.**

## Decision
Option 3. Default `ai_mode = manual`. Mock never reads handwriting: without a typed answer it leaves score null; with a typed answer and key it does a deterministic final-answer check. Every automatic result is `pending_review`; nothing is auto-accepted. Providers need `enabled` + `child_data_approved` (explicit confirmation); paid providers need a budget; local/api jobs fail with `provider_integration_not_implemented`.

## Consequences
Parent grades manually until P1 provider work (D-04, T-015) and benchmarking (T-013). Budget/quota machinery is exercised with zero-cost mock usage.

## Superseded by
—
