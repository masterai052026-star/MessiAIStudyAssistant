import Link from "next/link";
import type { T } from "@/i18n/server";
import type { Locale } from "@/i18n/messages";
import { nameOf } from "@/i18n/server";
import { PERIODS, type Period, subjectProgress, trendOf, stepTotals, commonErrors, weakTopics, recentFeedback } from "@/lib/learning";
import { Empty, Stat, fmtDate } from "./ui";

/** Inline SVG line chart of accepted scores (0–100 %). Numbers are also given as text for accessibility. */
function ScoreChart({ points, label }: { points: { at: string; pct: number }[]; label: string }) {
  if (points.length === 0) return null;
  const W = 300, H = 90, P = 6;
  const x = (i: number) => (points.length === 1 ? W / 2 : P + (i * (W - 2 * P)) / (points.length - 1));
  const y = (pct: number) => H - P - (pct / 100) * (H - 2 * P);
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="90" role="img" aria-label={label} className="score-chart">
      <line x1={P} x2={W - P} y1={y(50)} y2={y(50)} className="grid-line" />
      <line x1={P} x2={W - P} y1={y(80)} y2={y(80)} className="grid-line" />
      <path d={d} className="line" fill="none" />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.pct)} r={3.5} className="dot">
          <title>{`${p.at}: ${p.pct}%`}</title>
        </circle>
      ))}
    </svg>
  );
}

export async function LearningReport({ t, locale, studentId, days, basePath }: { t: T; locale: Locale; studentId: number; days: Period; basePath: string }) {
  const [subjects, steps, errors, weak, feedback] = await Promise.all([
    subjectProgress(studentId, days),
    stepTotals(studentId, days),
    commonErrors(studentId, days),
    weakTopics(studentId),
    recentFeedback(studentId),
  ]);
  const sep = basePath.includes("?") ? "&" : "?";
  const totalSteps = steps.right + steps.wrong;
  const graded = subjects.reduce((a, s) => a + s.graded, 0);
  const submitted = subjects.reduce((a, s) => a + s.submitted, 0);
  const allPts = subjects.flatMap((s) => s.points);
  const avg = allPts.length ? Math.round((allPts.reduce((a, p) => a + p.pct, 0) / allPts.length) * 10) / 10 : null;

  return (
    <div className="learning">
      <nav className="row" aria-label={t("learn.period")} style={{ marginBottom: "1rem" }}>
        {PERIODS.map((p) => (
          <Link key={p} href={`${basePath}${sep}days=${p}`} className={`btn btn-small ${p === days ? "" : "btn-ghost"}`} aria-current={p === days ? "page" : undefined}>
            {p === 0 ? t("learn.all_time") : t("learn.last_days", { n: p })}
          </Link>
        ))}
      </nav>

      <div className="stats">
        <Stat label={t("learn.submitted")} value={submitted} />
        <Stat label={t("learn.graded")} value={graded} />
        <Stat label={t("dash.avg_score")} value={avg === null ? "—" : `${avg}%`} />
        <Stat label={t("learn.steps_right")} value={totalSteps ? `${Math.round((steps.right / totalSteps) * 100)}%` : "—"} hint={t("learn.steps_detail", { right: steps.right, wrong: steps.wrong })} />
      </div>

      <h2>{t("learn.by_subject")}</h2>
      {graded === 0 && <Empty>{t("learn.no_data")}</Empty>}
      <div className="grid">
        {subjects
          .filter((s) => s.submitted > 0 || s.graded > 0)
          .map((s) => {
            const tr = trendOf(s.points);
            const last = s.points[s.points.length - 1];
            return (
              <section key={s.subject_id} className="card">
                <div className="spread">
                  <h3 style={{ margin: 0 }}>{nameOf(s, locale)}</h3>
                  {tr !== null && (
                    <span className={`badge ${tr > 0 ? "badge-accepted" : tr < 0 ? "badge-failed" : "badge-muted"}`}>
                      {tr > 0 ? `▲ +${tr}` : tr < 0 ? `▼ ${tr}` : "■ 0"}
                    </span>
                  )}
                </div>
                <p className="muted">
                  {t("learn.subject_line", { submitted: s.submitted, graded: s.graded, avg: s.avg_pct ?? "—" })}
                  {last && ` · ${t("learn.last", { pct: last.pct })}`}
                </p>
                <ScoreChart points={s.points} label={t("learn.chart_label", { subject: nameOf(s, locale), values: s.points.map((p) => `${p.pct}%`).join(", ") })} />
              </section>
            );
          })}
      </div>

      <div className="grid" style={{ marginTop: "1rem" }}>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("learn.common_errors")}</h2>
          {errors.length === 0 ? (
            <Empty>{t("learn.no_errors")}</Empty>
          ) : (
            <ul>
              {errors.map((e, i) => (
                <li key={i}>
                  <strong>{e.error_type}</strong> <span className="muted">· {nameOf(e, locale)} · ×{e.n}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("learn.review_topics")}</h2>
          {weak.length === 0 ? (
            <Empty>{t("learn.no_weak")}</Empty>
          ) : (
            <ul>
              {weak.map((w) => (
                <li key={w.topic_id}>
                  {nameOf(w, locale)} — <strong>{w.avg_pct}%</strong> <span className="muted">({t("learn.evidence_n", { n: w.evidence })})</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <h2>{t("learn.recent_feedback")}</h2>
      {feedback.length === 0 ? (
        <Empty>{t("learn.no_data")}</Empty>
      ) : (
        <div className="grid">
          {feedback.map((f) => (
            <section key={f.submission_id} className="card">
              <div className="spread">
                <strong>
                  #{f.submission_id} · {nameOf(f, locale)}
                </strong>
                <span className="score-big" style={{ fontSize: "1.1rem" }}>
                  {f.score} / {f.max_score}
                </span>
              </div>
              <p className="muted">{fmtDate(f.at, locale)}</p>
              {f.explanation && <p className="pre">{f.explanation}</p>}
              {f.suggested_exercise && (
                <p className="pre">
                  <strong>{t("result.suggested_exercise")}:</strong> {f.suggested_exercise}
                </p>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
