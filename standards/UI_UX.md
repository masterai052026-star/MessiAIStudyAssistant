# Standard — UI_UX (USDF 3.2 §7)

**Rules**
- Supported: modern Chromium, Firefox, Safari (desktop + mobile); widths 320–1920 px; portrait/landscape; mouse, touch, keyboard; 200 % zoom.
- WCAG 2.2 AA: labels on every input, visible focus, contrast ≥ 4.5:1, targets ≥ 44 px (24 px minimum), no colour-only meaning, `aria-live` for async status, skip link.
- Every screen defines loading/empty/error/success states; P1/P2 screens show the honest "planned" card.
- Vietnamese default, English toggle on every page (including login/setup); no hard-coded strings.
- Tables wrap in `.table-wrap` (horizontal scroll, no clipping); grids use `auto-fit` + `min()`.
- Child-appropriate tone: encouraging, no punitive language, no public ranking (MOT-01).

**Verify:** keyboard walk-through; axe scan; viewport matrix 320/375/768/1024/1440/1920 + zoom; vi/en visual check (T-012).

**Exceptions:** owner-approved with the affected screen and reason.
