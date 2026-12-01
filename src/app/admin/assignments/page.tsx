import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all } from "@/lib/db";
import { linkedStudents, pickStudentId, gradeOfStudent, subjectsForGrade, activeTopicsForGrade, rubricsForGrade } from "@/lib/queries";
import { Flash, Empty, StatusBadge, fmtDate } from "@/components/ui";
import { StudentPicker } from "@/components/StudentPicker";
import { createAssignmentAction, deleteAssignmentAction } from "@/app/actions/admin";

export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<{ student?: string; ok?: string; error?: string }> }) {
  const u = await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const students = await linkedStudents(u);
  const sid = pickStudentId(u, sp.student);
  if (!sid) return (<><h1>{t("nav.assignments")}</h1><Empty>{t("admin.no_students")}</Empty></>);
  const gradeId = (await gradeOfStudent(sid))!;
  const subjects = await subjectsForGrade(gradeId);
  const topics = await activeTopicsForGrade(gradeId);
  const rubrics = await rubricsForGrade(gradeId);
  const list = await all<{ id: number; title: string; due_date: string | null; status: string; question_text: string | null; answer_key: string | null; name_vi: string; name_en: string; rubric: string | null }>(
    `SELECT a.id, a.title, a.due_date, a.status, a.question_text, a.answer_key, s.name_vi, s.name_en, r.name AS rubric
     FROM assignments a JOIN subjects s ON s.id=a.subject_id LEFT JOIN rubrics r ON r.id=a.rubric_id
     WHERE a.student_id=$1 ORDER BY a.status, a.due_date NULLS LAST, a.id DESC`,
    [sid],
  );
  const here = `/admin/assignments?student=${sid}`;
  return (
    <>
      <h1>{t("nav.assignments")}</h1>
      <StudentPicker t={t} students={students} selected={sid} action="/admin/assignments" />
      <Flash t={t} sp={sp} />
      <section className="card">
        <h2 style={{ marginTop: 0 }}>{t("assignments.new")}</h2>
        <form action={createAssignmentAction} className="stack" style={{ maxWidth: "none" }}>
          <input type="hidden" name="student_id" value={sid} />
          <div className="grid">
            <label>
              {t("field.title")}
              <input name="title" required maxLength={200} />
            </label>
            <label>
              {t("field.subject")}
              <select name="subject_id" required>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {nameOf(s, locale)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("field.topic")}
              <span className="hint">{t("assignments.topic_hint")}</span>
              <select name="topic_id">
                <option value="">—</option>
                {subjects.map((s) => (
                  <optgroup key={s.id} label={nameOf(s, locale)}>
                    {topics
                      .filter((x) => x.subject_id === s.id)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {nameOf(x, locale)}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label>
              {t("field.rubric")}
              <select name="rubric_id">
                <option value="">{t("assignments.default_rubric")}</option>
                {subjects.map((s) => (
                  <optgroup key={s.id} label={nameOf(s, locale)}>
                    {rubrics
                      .filter((r) => r.subject_id === s.id)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.max_score})
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label>
              {t("field.due_date")}
              <input name="due_date" type="date" />
            </label>
          </div>
          <label>
            {t("field.instructions")}
            <textarea name="instructions" maxLength={4000} />
          </label>
          <label>
            {t("field.question")}
            <span className="hint">{t("assignments.question_hint")}</span>
            <textarea name="question_text" maxLength={4000} />
          </label>
          <label>
            {t("field.answer_key")}
            <span className="hint">{t("assignments.answer_key_hint")}</span>
            <input name="answer_key" maxLength={2000} />
          </label>
          <button className="btn" type="submit">
            {t("assignments.create")}
          </button>
        </form>
      </section>
      <h2>{t("assignments.list")}</h2>
      {list.length === 0 ? (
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
                <th>{t("field.answer_key")}</th>
                <th>
                  <span className="sr-only">{t("common.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.title}
                    {a.rubric && <div className="muted">{a.rubric}</div>}
                  </td>
                  <td>{nameOf(a, locale)}</td>
                  <td>{fmtDate(a.due_date, locale)}</td>
                  <td>
                    <StatusBadge t={t} status={a.status} />
                  </td>
                  <td>{a.answer_key ? "✔" : "—"}</td>
                  <td>
                    <form action={deleteAssignmentAction}>
                      <input type="hidden" name="assignment_id" value={a.id} />
                      <input type="hidden" name="back" value={here} />
                      <button className="btn btn-ghost btn-small" type="submit">
                        {t("common.delete")}
                      </button>
                    </form>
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
