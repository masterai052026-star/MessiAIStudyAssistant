import { cookies, headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all } from "@/lib/db";
import { linkedStudents } from "@/lib/queries";
import { Flash, Empty } from "@/components/ui";
import { createStudentAction, resetLinkAction, toggleStudentActiveAction, deleteStudentAction } from "@/app/actions/admin";
import { LINK_COOKIE } from "@/lib/http";

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const u = await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const students = await linkedStudents(u);
  const grades = await all<{ id: number; name_vi: string; name_en: string }>("SELECT id, name_vi, name_en FROM grades ORDER BY sort, id");
  // One-time invite/reset link (cookie expires after 5 minutes).
  let link: { kind: string; token: string; name: string } | null = null;
  try {
    const raw = (await cookies()).get(LINK_COOKIE)?.value;
    link = raw ? JSON.parse(raw) : null;
  } catch {
    link = null;
  }
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  return (
    <>
      <h1>{t("nav.students")}</h1>
      <Flash t={t} sp={sp} />
      {link && (sp.ok === "student_created" || sp.ok === "link_created") && (
        <section className="card" style={{ borderColor: "var(--primary)" }}>
          <h2 style={{ marginTop: 0 }}>{t(link.kind === "invite" ? "students.invite_link" : "students.reset_link")}</h2>
          <p>{t("students.link_hint", { name: link.name })}</p>
          <input readOnly value={`${origin}/activate/${link.token}`} aria-label={t("students.link_label")} />
        </section>
      )}
      <section className="card">
        <h2 style={{ marginTop: 0 }}>{t("students.add")}</h2>
        <form action={createStudentAction} className="stack">
          <label>
            {t("field.display_name")}
            <input name="display_name" required maxLength={100} />
          </label>
          <label>
            {t("field.username")}
            <span className="hint">{t("hint.username")}</span>
            <input name="username" required pattern="[a-zA-Z0-9._\-]{3,40}" autoComplete="off" />
          </label>
          <label>
            {t("field.grade")}
            <select name="grade_id" required>
              {grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {nameOf(g, locale)}
                </option>
              ))}
            </select>
          </label>
          <button className="btn" type="submit">
            {t("students.create")}
          </button>
        </form>
      </section>
      <h2>{t("students.list")}</h2>
      {students.length === 0 ? (
        <Empty>{t("admin.no_students")}</Empty>
      ) : (
        <div className="grid">
          {students.map((s) => (
            <article key={s.id} className="card">
              <h3 style={{ marginTop: 0 }}>
                {s.display_name} <span className="muted">({s.username})</span>
              </h3>
              <p className="muted">
                {locale === "en" ? s.grade_en : s.grade_vi} · {s.active ? t("students.active") : t("students.inactive")}
              </p>
              <div className="row">
                <form action={resetLinkAction}>
                  <input type="hidden" name="student_id" value={s.id} />
                  <button className="btn btn-secondary btn-small" type="submit">
                    {t("students.make_reset_link")}
                  </button>
                </form>
                <form action={toggleStudentActiveAction}>
                  <input type="hidden" name="student_id" value={s.id} />
                  <button className="btn btn-ghost btn-small" type="submit">
                    {s.active ? t("students.deactivate") : t("students.activate")}
                  </button>
                </form>
                <a className="btn btn-ghost btn-small" href={`/api/students/${s.id}/export`}>
                  {t("students.export")}
                </a>
              </div>
              <details style={{ marginTop: "0.75rem" }}>
                <summary>{t("students.delete")}</summary>
                <p className="muted">{t("students.delete_warning")}</p>
                <form action={deleteStudentAction} className="inline">
                  <input type="hidden" name="student_id" value={s.id} />
                  <label>
                    {t("students.type_username", { username: s.username })}
                    <input name="confirm" required autoComplete="off" />
                  </label>
                  <button className="btn btn-danger btn-small" type="submit">
                    {t("students.delete_confirm")}
                  </button>
                </form>
              </details>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
