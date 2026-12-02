# ADR-0003 — Parent-operated Gemini Gem grading workspace

- **Date:** 2026-12-01
- **Status:** Superseded by [ADR-0004](0004-student-self-check-gemini-skill.md) on 2026-12-01 (feature moved to the student account; Gems replaced by skills).
- **Deciders:** Project owner (parent/admin)

## Context
The owner wants an admin menu **"Chấm bài"** that gives direct access to a Gemini Agent (Gem) they created on gemini.google.com with their own Google account. Embedding was requested first, but `https://gemini.google.com` responds with `X-Frame-Options: DENY` (verified 2026-12-01), so it cannot be shown in an iframe. Gems are not callable through the Gemini API.

## Alternatives
1. iframe embed — technically blocked by Google.
2. Proxy/extension to bypass framing — breaks Google sign-in, violates terms; rejected.
3. Gemini API integration inside the app — Gems unavailable via API; would make the app itself send child data and possibly incur cost (BC-02…BC-04, AI-01); out of scope.
4. **Grading workspace + Gem opened in a docked browser window (chosen).**

## Decision
- New admin route `/admin/grading` (nav "Chấm bài"): queue of submissions needing grading, the submission's evidence/question/key, and a Gemini panel.
- "Mở Gemini Agent" opens the configured Gem with `window.open` in a popup on the right half of the screen; the parent's own Google session is used. The app sends **nothing** to Google.
- Helpers: copy page image (as PNG) / download PDF, copy a generated grading prompt (question, key, rubric, bounds, JSON schema, AI response language).
- The parent pastes Gemini's reply; it is parsed (```json fences stripped), validated by `validateImport` (score bounds, schema) and stored as a new accepted `import` revision with reviewer + reason — same GRD-03 history rules.
- Gem URLs (default + per-subject) stored in `settings` (`gemini_gem_url`, `gemini_gem_url:<SUBJECT>`); only `https://gemini.google.com/gem/…` or `/app` accepted.
- Each "open Gemini" click is audited (`grading.gemini_opened`).

## Consequences
- Child homework images may be processed by Google when the parent chooses to paste them into Gemini: this is a parent action outside the app, but it conflicts with BRD constraint BC-02 as written ("no child data to Gemini"). **D-08** records the owner's decision; the UI shows a privacy notice recommending turning off Gemini Apps Activity.
- The app's own AI gating (AI-01/ADR-0002) is unchanged: no provider calls are made by the server.
- Popup blockers may stop the window; the UI explains how to allow it.

## Superseded by
ADR-0004
