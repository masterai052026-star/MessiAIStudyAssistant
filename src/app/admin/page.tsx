import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { one } from "@/lib/db";
import { linkedStudents, studentMetrics, subjectTrends, pickStudentId } from "@/lib/queries";
import { providerUsage } from "@/lib/ai";
import { Stat, Empty, StatusBadge } from "@/components/ui";
import { SubjectBars } from "@/components/SubjectBars";
import { StudentPicker } from "@/components/StudentPicker";

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  const u = await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const students = await linkedStudents(u);
  const sid = pickStudentId(u, sp.student);
  const reviewQueue = (await one<{ n: number }>(
    "SELECT COUNT(*)::int AS n FROM submissions WHERE student_id = ANY($1::int[]) AND status IN ('awaiting_review','needs_clarification','failed')",
    [u.linkedStudentIds],
  ))!.n;
  const usage = await providerUsage();
  const worst = usage.filter((p) => p.enabled).sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0))[0];
  if (!sid) {
    return (
      <>
        <h1>{t("nav.dashboard")}</h1>
        <section className="card">
          <Empty>{t("admin.no_students")}</Empty>
          <Link className="btn" href="/admin/students">
            {t("students.add")}
          </Link>
        </section>
      </>
    );
  }
  const m = await studentMetrics(sid);
  const trends = await subjectTrends(sid);
  const name = students.find((s) => s.id === sid)?.display_name ?? "";
  return (
    <>
      <h1>
        {t("nav.dashboard")} · {name}
      </h1>
      <StudentPicker t={t} students={students} selected={sid} action="/admin" />
      <div className="stats">
        <Stat label={t("admin.review_queue")} value={reviewQueue} />
        <Stat label={t("dash.open_tasks")} value={m.open_tasks} hint={m.overdue_tasks ? t("dash.overdue_n", { n: m.overdue_tasks }) : undefined} />
        <Stat label={t("dash.done_7d")} value={m.done_tasks_7d} hint={t("dash.done_total", { n: m.done_tasks_total })} />
        <Stat label={t("dash.minutes_7d")} value={m.minutes_7d} />
        <Stat label={t("dash.avg_score")} value={m.avg_score_pct === null ? "—" : `${m.avg_score_pct}%`} hint={t("dash.accepted_n", { n: m.accepted_count })} />
      </div>
      <div className="grid">
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("dash.by_subject")}</h2>
          <SubjectBars t={t} locale={locale} rows={trends} />
          <p className="muted">{t("dash.accepted_only")}</p>
        </section>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("nav.ai_usage")}</h2>
          {worst ? (
            <p>
              {worst.name}: <StatusBadge t={t} status={worst.level} />
            </p>
          ) : (
            <Empty>{t("ai.none_enabled")}</Empty>
          )}
          <Link href="/admin/ai-usage">{t("common.view_all")}</Link>
          <h2>{t("nav.review")}</h2>
          <Link className="btn" href="/admin/review">
            {t("admin.open_review", { n: reviewQueue })}
          </Link>
        </section>
      </div>
    </>
  );
}
