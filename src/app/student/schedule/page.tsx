import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all } from "@/lib/db";
import { Flash, Empty, StatusBadge, fmtDate } from "@/components/ui";
import { completeTaskAction } from "@/app/actions/student";

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const u = await requireUser("student");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const tasks = await all<{ id: number; title: string; instructions: string | null; due_date: string | null; status: string; minutes_spent: number | null; overdue: boolean; name_vi: string; name_en: string }>(
    `SELECT a.id, a.title, a.instructions, a.due_date, a.status, a.minutes_spent, (a.status='todo' AND a.due_date < CURRENT_DATE) AS overdue, s.name_vi, s.name_en
     FROM assignments a JOIN subjects s ON s.id=a.subject_id WHERE a.student_id=$1
     ORDER BY (a.status='done'), a.due_date NULLS LAST, a.id`,
    [u.studentId],
  );
  const goals = await all<{ id: number; period: string; description: string; target_count: number; progress: number }>(
    `SELECT g.id, g.period, g.description, g.target_count,
       (SELECT COUNT(*) FROM assignments a WHERE a.student_id=g.student_id AND a.status='done'
          AND a.completed_at >= CASE WHEN g.period='daily' THEN date_trunc('day', now()) ELSE date_trunc('week', now()) END)::int AS progress
     FROM goals g WHERE g.student_id=$1 AND g.active ORDER BY g.period, g.id`,
    [u.studentId],
  );
  return (
    <>
      <h1>{t("nav.schedule")}</h1>
      <Flash t={t} sp={sp} />
      <section className="card">
        <h2>{t("plans.goals")}</h2>
        {goals.length ? (
          <ul>
            {goals.map((g) => (
              <li key={g.id}>
                <strong>{t(g.period === "daily" ? "plans.daily" : "plans.weekly")}:</strong> {g.description} —{" "}
                {t("plans.goal_progress", { done: Math.min(g.progress, g.target_count), target: g.target_count })}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{t("plans.no_goals")}</Empty>
        )}
      </section>
      <h2>{t("schedule.tasks")}</h2>
      {tasks.length === 0 && <Empty>{t("dash.no_tasks")}</Empty>}
      <div className="grid">
        {tasks.map((a) => (
          <article key={a.id} className="card">
            <div className="spread">
              <h3 style={{ margin: 0 }}>{a.title}</h3>
              <StatusBadge t={t} status={a.status} />
            </div>
            <p className="muted">
              {nameOf(a, locale)} · {t("field.due_date")}: {fmtDate(a.due_date, locale)}
              {a.overdue && <strong style={{ color: "var(--danger)" }}> · {t("schedule.overdue")}</strong>}
            </p>
            {a.instructions && <p className="pre">{a.instructions}</p>}
            {a.status === "todo" ? (
              <div className="row">
                <Link className="btn btn-secondary btn-small" href={`/student/scan?assignment=${a.id}`}>
                  {t("schedule.submit_work")}
                </Link>
                <form action={completeTaskAction} className="inline">
                  <input type="hidden" name="assignment_id" value={a.id} />
                  <label style={{ fontWeight: 400 }}>
                    {t("schedule.minutes")}
                    <input name="minutes" type="number" min={0} max={600} inputMode="numeric" style={{ width: "7rem" }} />
                  </label>
                  <button className="btn btn-small" type="submit">
                    {t("schedule.mark_done")}
                  </button>
                </form>
              </div>
            ) : (
              <form action={completeTaskAction}>
                <input type="hidden" name="assignment_id" value={a.id} />
                <input type="hidden" name="reopen" value="1" />
                <p className="muted">{a.minutes_spent !== null ? t("schedule.spent", { n: a.minutes_spent }) : null}</p>
                <button className="btn btn-ghost btn-small" type="submit">
                  {t("schedule.reopen")}
                </button>
              </form>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
