# UI_UX

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Design system, flows, states, responsive and accessibility rules | Draft | Project owner (parent/admin) | 2026-12-01 | I18N-01, SUB-01, PRD UX | Visual brand (none yet) |

## Design system — "Midnight Ocean" (owner request 2026-12-01: black + ocean/navy blue)
Tokens in `src/app/globals.css`: page `--bg #05080f` with subtle blue radial glows; navy surfaces `--surface #0c1424`, `--surface-2 #111d33`; text `#e8eef9` (16.9:1), muted `#9aaccb` (8.0:1); accents ocean blue `--primary #2f8ff0`, button `--primary-strong #1d6fd1` (white text 5.0:1), sky `--accent #38bdf8`; status ok/warn/danger as translucent tints with light text. `color-scheme: dark`. Components: gradient brand mark, cards with soft shadow, stat tiles with blue top bar, pill badges with status dot, gradient primary buttons (min 44 px), inline SVG nav icons (`src/components/Icon.tsx`), two-column auth layout with brand hero (`AuthFrame`, hero hidden < 960 px). Mobile (< 600 px): top bar collapses to icons, labels kept for screen readers.

## Navigation
Top bar: brand, user + role, language switch (returns to same page), logout. Sidebar (≥900 px) / horizontal scrolling nav (<900 px). Student: Dashboard, Schedule, Scan Homework, Grading (Chấm bài — 3-column workspace ≥1100 px: my work · evidence + results · Gemini panel), Subjects, English, Tutor, Practice, Mistakes, Progress, Profile. Admin: Dashboard, Students, Curriculum, Assignments, Review, Plans, Reports, AI Usage, Settings, Audit. Active item uses `aria-current="page"`.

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
