import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all } from "@/lib/db";
import { subjectTrends, topicMastery } from "@/lib/queries";
import { Empty, StatusBadge, fmtDateTime, fmtScore } from "@/components/ui";
import { SubjectBars } from "@/components/SubjectBars";

export default async function ProgressPage() {
  const u = await requireUser("student");
  const { t, locale } = await getT();
  const subs = await all<{ id: number; status: string; created_at: Date; name_vi: string; name_en: string; score: number | null; max_score: number | null }>(
    `SELECT s.id, s.status, s.created_at, sj.name_vi, sj.name_en, r.score, r.max_score
     FROM submissions s JOIN subjects sj ON sj.id=s.subject_id
     LEFT JOIN grading_results r ON r.submission_id=s.id AND r.status='accepted'
     WHERE s.student_id=$1 ORDER BY s.created_at DESC LIMIT 100`,
    [u.studentId],
  );
  const trends = await subjectTrends(u.studentId!);
  const mastery = await topicMastery(u.studentId!);
  return (
    <>
      <h1>{t("nav.progress")}</h1>
      <div className="grid">
        <section className="card">
          <h2>{t("dash.by_subject")}</h2>
          <SubjectBars t={t} locale={locale} rows={trends} />
        </section>
        <section className="card">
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
      </div>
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
                  <td>{fmtScore(s.score, s.max_score)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
