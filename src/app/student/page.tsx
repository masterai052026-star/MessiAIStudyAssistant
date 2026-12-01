import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all } from "@/lib/db";
import { studentMetrics, subjectTrends } from "@/lib/queries";
import { Stat, Empty, fmtDate } from "@/components/ui";
import { SubjectBars } from "@/components/SubjectBars";

export default async function StudentDashboard() {
  const u = await requireUser("student");
  const { t, locale } = await getT();
  const m = await studentMetrics(u.studentId!);
  const trends = await subjectTrends(u.studentId!);
  const upcoming = await all<{ id: number; title: string; due_date: string | null; name_vi: string; name_en: string }>(
    `SELECT a.id, a.title, a.due_date, s.name_vi, s.name_en FROM assignments a JOIN subjects s ON s.id=a.subject_id
     WHERE a.student_id=$1 AND a.status='todo' ORDER BY a.due_date NULLS LAST, a.id LIMIT 5`,
    [u.studentId],
  );
  return (
    <>
      <h1>{t("dash.hello", { name: u.displayName })}</h1>
      <div className="stats">
        <Stat label={t("dash.open_tasks")} value={m.open_tasks} hint={m.overdue_tasks ? t("dash.overdue_n", { n: m.overdue_tasks }) : undefined} />
        <Stat label={t("dash.done_7d")} value={m.done_tasks_7d} />
        <Stat label={t("dash.minutes_7d")} value={m.minutes_7d} />
        <Stat label={t("dash.avg_score")} value={m.avg_score_pct === null ? "—" : `${m.avg_score_pct}%`} hint={t("dash.accepted_n", { n: m.accepted_count })} />
      </div>
      <div className="grid">
        <section className="card">
          <div className="spread">
            <h2>{t("dash.upcoming")}</h2>
            <Link href="/student/schedule">{t("common.view_all")}</Link>
          </div>
          {upcoming.length ? (
            <ul>
              {upcoming.map((a) => (
                <li key={a.id}>
                  <strong>{a.title}</strong> · {nameOf(a, locale)} · {fmtDate(a.due_date, locale)}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{t("dash.no_tasks")}</Empty>
          )}
          <Link className="btn" href="/student/scan">
            {t("nav.scan")}
          </Link>
        </section>
        <section className="card">
          <h2>{t("dash.by_subject")}</h2>
          <SubjectBars t={t} locale={locale} rows={trends} />
        </section>
      </div>
    </>
  );
}
