# UI_UX

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Design system, flows, states, responsive and accessibility rules | Draft | Project owner (parent/admin) | 2026-12-01 | I18N-01, SUB-01, PRD UX | Visual brand (none yet) |

## Design system
Tokens in `src/app/globals.css` (`--primary #1f5fbf`, text `#1c2433` on `#f6f7fb`/white, danger/ok/warn soft pairs). System font stack (Vietnamese diacritics supported). Components: card, stats, table-wrap, badge (status-coloured), flash (ok/error/warn), buttons (primary/secondary/ghost/danger, min 44 px), meter bars with text values.

## Navigation
Top bar: brand, user + role, language switch (returns to same page), logout. Sidebar (≥900 px) / horizontal scrolling nav (<900 px). Student: Dashboard, Schedule, Scan Homework, Subjects, English, Tutor, Practice, Mistakes, Progress, Profile. Admin: Dashboard, Students, Curriculum, Assignments, Review, Plans, Reports, AI Usage, Settings, Audit. Active item uses `aria-current="page"`.

## Key flows
Setup → login → (admin) add student → invite link; Scan: choose work → add pages (upload/camera) → edit → submit → status page polls every 2 s; Review: evidence + context → accept / manual grade / import / clarify / regrade; history table.

## States
Every list has an empty state; forms show translated error/success banners (`role="alert"`/`"status"`); polling status is `aria-live="polite"`; buttons show busy text while uploading; P1/P2 pages show a "planned" card (no fake functionality).

## Responsive & input
Fluid layout with `clamp()` spacing and `auto-fit` grids; tables scroll horizontally inside `.table-wrap` rather than clipping. Targets: 320, 375, 768, 1024, 1440, 1920 px and 200 % zoom (to be verified, T-012). Touch targets ≥ 44 px; camera prefers rear camera on phones.

## Accessibility (WCAG 2.2 AA target)
Skip link; labelled inputs; `lang` on html follows locale; focus outline 3 px; page reorder/rotate buttons have per-page `aria-label`s; charts always include numeric text; reduced-motion respected; colour never the only signal (✔/✘/? with labels).

## Localization
Vietnamese default; all UI strings in `src/i18n/messages.ts`; dates via `toLocaleDateString` (vi-VN / en-GB). Curriculum names stored in both languages (`name_vi`, `name_en`).

## Acceptance checks
Keyboard-only run through each flow; axe scan per page; viewport matrix above; vi/en screenshots for clipping — all pending in T-012.
