// Server-rendered SVG donut (no client JS). Used by Admin → AI Budget to show usage against the monthly budget.
// Colors validated with the dataviz palette checker on the navy card surface (#0c1424): blue #338ced, orange #e76624.
// The "remaining" slice is a recessive track. Identity is never color-alone: the legend repeats every value as text.

export interface DonutSlice {
  label: string;
  value: number;
  /** Text shown in the legend and tooltip, e.g. "$0.02" or "4.9k tokens". */
  display: string;
  kind: "series1" | "series2" | "track";
}

const R = 52;
const STROKE = 16;
const C = 2 * Math.PI * R;
const GAP = 2; // px of surface between adjacent segments
const MIN_ARC = 3; // a non-zero slice is always at least visible

export function DonutChart({ slices, center, centerSub, ariaLabel }: { slices: DonutSlice[]; center: string; centerSub?: string; ariaLabel: string }) {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  const visible = slices.filter((s) => s.value > 0);
  const gaps = visible.length > 1 ? GAP : 0;
  let offset = 0;
  const arcs = visible.map((s) => {
    const raw = total > 0 ? (s.value / total) * C : 0;
    const len = Math.max(MIN_ARC, raw - gaps);
    const a = { s, len, offset };
    offset += Math.max(raw, MIN_ARC + gaps);
    return a;
  });

  return (
    <figure className="donut">
      <svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label={ariaLabel}>
        <circle cx="70" cy="70" r={R} fill="none" className="donut-track" strokeWidth={STROKE} />
        {arcs.map(({ s, len, offset: off }) => (
          <circle
            key={s.label}
            cx="70"
            cy="70"
            r={R}
            fill="none"
            className={`donut-seg donut-${s.kind}`}
            strokeWidth={STROKE}
            strokeDasharray={`${len} ${C - len}`}
            strokeDashoffset={-off}
            transform="rotate(-90 70 70)"
          >
            <title>{`${s.label}: ${s.display}`}</title>
          </circle>
        ))}
        <text x="70" y={centerSub ? 68 : 75} textAnchor="middle" className="donut-center">
          {center}
        </text>
        {centerSub && (
          <text x="70" y="86" textAnchor="middle" className="donut-center-sub">
            {centerSub}
          </text>
        )}
      </svg>
      <figcaption>
        <ul className="donut-legend">
          {slices.map((s) => (
            <li key={s.label}>
              <span className={`donut-key donut-${s.kind}`} aria-hidden="true" />
              <span className="muted">{s.label}</span>
              <strong>{s.display}</strong>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
