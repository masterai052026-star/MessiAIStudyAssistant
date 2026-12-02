import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all } from "@/lib/db";
import { topicMastery } from "@/lib/queries";
import { toPeriod } from "@/lib/learning";
import { getVisibility, studentSeesPending } from "@/lib/result-visibility";
import { LearningReport } from "@/components/LearningReport";
import { Empty, StatusBadge, fmtDateTime, fmtScore } from "@/components/ui";

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const u = await requireUser("student");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const showDraft = studentSeesPending(await getVisibility());
  const subs = await all<{ id: number; status: string; created_at: Date; name_vi: string; name_en: string; score: number | null; max_score: number | null; draft_score: number | null; draft_max: number | null }>(
    `SELECT s.id, s.status, s.created_at, sj.name_vi, sj.name_en, r.score, r.max_score, d.score AS draft_score, d.max_score AS draft_max
     FROM submissions s JOIN subjects sj ON sj.id=s.subject_id
     LEFT JOIN grading_results r ON r.submission_id=s.id AND r.status='accepted'
     LEFT JOIN LATERAL (SELECT score, max_score FROM grading_results x WHERE x.submission_id=s.id AND x.source='ai' AND x.status='pending_review' AND $2::boolean ORDER BY revision DESC LIMIT 1) d ON true
     WHERE s.student_id=$1 ORDER BY s.created_at DESC LIMIT 100`,
    [u.studentId, showDraft],
  );
  const mastery = await topicMastery(u.studentId!);
  return (
    <>
      <div className="page-head">
        <h1>{t("nav.progress")}</h1>
        <p>{t("learn.intro_student")}</p>
      </div>
      <LearningReport t={t} locale={locale} studentId={u.studentId!} days={toPeriod(sp.days)} basePath="/student/progress" />
      <section className="card" style={{ marginTop: "1rem" }}>
        <h2>{t("progress.topics")}</h2>
        {mastery.length ? (
          <ul>
            {mastery.map((m) => (
              <li key={m.topic_id}>
                {nameOf(m, locale)}: {t("subjects.mastery", { pct: m.avg_pct, n: m.evidence })}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{t("dash.no_scores")}</Empty>
        )}
      </section>
      <h2>{t("progress.submissions")}</h2>
      {subs.length === 0 ? (
        <Empty>{t("progress.no_submissions")}</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>{t("field.subject")}</th>
                <th>{t("common.date")}</th>
                <th>{t("common.status")}</th>
                <th>{t("field.score")}</th>
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link href={`/student/submissions/${s.id}`}>#{s.id}</Link>
                  </td>
                  <td>{nameOf(s, locale)}</td>
                  <td>{fmtDateTime(s.created_at, locale)}</td>
                  <td>
                    <StatusBadge t={t} status={s.status} />
                  </td>
                  <td>
                    {s.score !== null ? fmtScore(s.score, s.max_score) : s.draft_score !== null ? `${fmtScore(s.draft_score, s.draft_max)} · ${t("vis.ai_short")}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
