import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all } from "@/lib/db";
import { topicMastery } from "@/lib/queries";
import { toPeriod } from "@/lib/learning";
import { getVisibility, studentSeesPending } from "@/lib/result-visibility";
import { LearningReport } from "@/components/LearningReport";
import { Empty, fmtDateTime } from "@/components/ui";
import { LIST_JOINS, LIST_COLUMNS, type ListFacts } from "@/lib/submission-view";
import { AiScoreCell, ParentScoreCell, ParentDoneCell } from "@/components/SubmissionStatus";

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const u = await requireUser("student");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const showDraft = studentSeesPending(await getVisibility());
  // Unreviewed AI scores are shown to the student only when the visibility setting allows it (mode A).
  const subs = await all<ListFacts & { id: number; created_at: Date; name_vi: string; name_en: string }>(
    `SELECT s.id, s.status, s.created_at, sj.name_vi, sj.name_en, ${LIST_COLUMNS}
     FROM submissions s JOIN subjects sj ON sj.id=s.subject_id
     ${LIST_JOINS}
     WHERE s.student_id=$1 ORDER BY s.created_at DESC LIMIT 100`,
    [u.studentId],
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
                <th>{t("sv.col_ai_score")}</th>
                <th>{t("sv.col_parent_score")}</th>
                <th>{t("sv.col_parent")}</th>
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
                    <AiScoreCell t={t} f={s} mayShowPending={showDraft} />
                  </td>
                  <td>
                    <ParentScoreCell f={s} />
                  </td>
                  <td>
                    <ParentDoneCell t={t} f={s} />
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
