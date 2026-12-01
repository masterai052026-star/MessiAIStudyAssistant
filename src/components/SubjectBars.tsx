import type { T } from "@/i18n/server";
import type { Locale } from "@/i18n/messages";
import type { SubjectTrend } from "@/lib/queries";
import { nameOf } from "@/i18n/server";

/** Accepted-score average per subject with 30-day trend arrow. Text values accompany every bar. */
export function SubjectBars({ t, locale, rows }: { t: T; locale: Locale; rows: SubjectTrend[] }) {
  if (!rows.some((r) => r.n > 0)) return <p className="empty">{t("dash.no_scores")}</p>;
  return (
    <div>
      {rows.map((r) => {
        const trend =
          r.last_30_pct !== null && r.prev_30_pct !== null
            ? r.last_30_pct > r.prev_30_pct
              ? `▲ ${t("trend.up")}`
              : r.last_30_pct < r.prev_30_pct
                ? `▼ ${t("trend.down")}`
                : `■ ${t("trend.flat")}`
            : "";
        return (
          <div className="bar-row" key={r.subject_id}>
            <span>{nameOf(r, locale)}</span>
            <div className="meter" aria-hidden="true">
              <span style={{ width: `${r.avg_pct ?? 0}%` }} />
            </div>
            <span className="muted" style={{ whiteSpace: "nowrap" }}>
              {r.avg_pct === null ? "—" : `${r.avg_pct}%`} ({r.n}) {trend}
            </span>
          </div>
        );
      })}
    </div>
  );
}
