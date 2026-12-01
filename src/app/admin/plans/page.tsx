import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all } from "@/lib/db";
import { linkedStudents, pickStudentId } from "@/lib/queries";
import { Flash, Empty, fmtDate } from "@/components/ui";
import { StudentPicker } from "@/components/StudentPicker";
import { addGoalAction, toggleGoalAction, updateAssignmentAction } from "@/app/actions/admin";

/** PLAN-01: daily/weekly goals and the editable schedule (due dates, status). */
export default async function PlansPage({ searchParams }: { searchParams: Promise<{ student?: string; ok?: string; error?: string }> }) {
  const u = await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const students = await linkedStudents(u);
  const sid = pickStudentId(u, sp.student);
  if (!sid) return (<><h1>{t("nav.plans")}</h1><Empty>{t("admin.no_students")}</Empty></>);
  const here = `/admin/plans?student=${sid}`;
  const goals = await all<{ id: number; period: string; description: string; target_count: number; active: boolean; progress: number }>(
    `SELECT g.id, g.period, g.description, g.target_count, g.active,
       (SELECT COUNT(*) FROM assignments a WHERE a.student_id=g.student_id AND a.status='done'
          AND a.completed_at >= CASE WHEN g.period='daily' THEN date_trunc('day', now()) ELSE date_trunc('week', now()) END)::int AS progress
     FROM goals g WHERE g.student_id=$1 ORDER BY g.active DESC, g.period, g.id`,
    [sid],
  );
  const tasks = await all<{ id: number; title: string; due_date: string | null; status: string; name_vi: string; name_en: string; minutes_spent: number | null }>(
    `SELECT a.id, a.title, a.due_date, a.status, a.minutes_spent, s.name_vi, s.name_en FROM assignments a JOIN subjects s ON s.id=a.subject_id
     WHERE a.student_id=$1 ORDER BY a.due_date NULLS LAST, a.id`,
    [sid],
  );
  return (
    <>
      <h1>{t("nav.plans")}</h1>
      <StudentPicker t={t} students={students} selected={sid} action="/admin/plans" />
      <Flash t={t} sp={sp} />
      <section className="card">
        <h2 style={{ marginTop: 0 }}>{t("plans.goals")}</h2>
        {goals.length === 0 && <Empty>{t("plans.no_goals")}</Empty>}
        <ul>
          {goals.map((g) => (
            <li key={g.id} className="row">
              <span style={{ opacity: g.active ? 1 : 0.6 }}>
                <strong>{t(g.period === "daily" ? "plans.daily" : "plans.weekly")}:</strong> {g.description} —{" "}
                {t("plans.goal_progress", { done: Math.min(g.progress, g.target_count), target: g.target_count })}
              </span>
              <form action={toggleGoalAction}>
                <input type="hidden" name="goal_id" value={g.id} />
                <input type="hidden" name="back" value={here} />
                <button className="btn btn-ghost btn-small" type="submit">
                  {g.active ? t("plans.pause") : t("plans.resume")}
                </button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addGoalAction} className="inline">
          <input type="hidden" name="student_id" value={sid} />
          <label>
            {t("plans.period")}
            <select name="period">
              <option value="daily">{t("plans.daily")}</option>
              <option value="weekly">{t("plans.weekly")}</option>
            </select>
          </label>
          <label style={{ flex: "1 1 240px" }}>
            {t("plans.goal_description")}
            <input name="description" required maxLength={200} />
          </label>
          <label>
            {t("plans.target")}
            <input name="target_count" type="number" min={1} max={100} defaultValue={1} style={{ width: "6rem" }} />
          </label>
          <button className="btn btn-secondary" type="submit">
            {t("common.add")}
          </button>
        </form>
      </section>
      <h2>{t("plans.schedule")}</h2>
      {tasks.length === 0 ? (
        <Empty>{t("dash.no_tasks")}</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("field.title")}</th>
                <th>{t("field.subject")}</th>
                <th>{t("field.due_date")}</th>
                <th>{t("common.status")}</th>
                <th>{t("schedule.minutes")}</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((a) => (
                <tr key={a.id}>
                  <td>{a.title}</td>
                  <td>{nameOf(a, locale)}</td>
                  <td colSpan={2}>
                    <form action={updateAssignmentAction} className="inline">
                      <input type="hidden" name="assignment_id" value={a.id} />
                      <input type="hidden" name="back" value={here} />
                      <label className="sr-label">
                        <span className="sr-only">{t("field.due_date")}</span>
                        <input name="due_date" type="date" defaultValue={a.due_date ?? ""} aria-label={`${t("field.due_date")} — ${a.title}`} />
                      </label>
                      <select name="status" defaultValue={a.status} aria-label={`${t("common.status")} — ${a.title}`}>
                        <option value="todo">{t("status.todo")}</option>
                        <option value="done">{t("status.done")}</option>
                      </select>
                      <button className="btn btn-ghost btn-small" type="submit">
                        {t("common.save")}
                      </button>
                    </form>
                    <span className="muted">{fmtDate(a.due_date, locale)}</span>
                  </td>
                  <td>{a.minutes_spent ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
