import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all, getSetting } from "@/lib/db";
import { linkedStudents, pickStudentId, gradeOfStudent, subjectsForGrade, activeTopicsForGrade } from "@/lib/queries";
import { Empty, fmtDateTime } from "@/components/ui";
import { ScanForm } from "@/components/ScanForm";
import { scanLabels } from "@/lib/scan-labels";
import { LIST_JOINS, LIST_COLUMNS, type ListFacts } from "@/lib/submission-view";
import { AiScoreCell, ParentScoreCell, ParentDoneCell } from "@/components/SubmissionStatus";

const FILTERS = ["open", "accepted", "all"] as const;

export default async function ReviewList({ searchParams }: { searchParams: Promise<{ f?: string; student?: string }> }) {
  const u = await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const f = (FILTERS as readonly string[]).includes(sp.f ?? "") ? sp.f! : "open";
  const statusFilter = f === "open" ? ["queued", "grading", "awaiting_review", "needs_clarification", "failed"] : f === "accepted" ? ["accepted"] : null;
  const rows = await all<ListFacts & { id: number; created_at: Date; student: string; name_vi: string; name_en: string; question_text: string | null }>(
    `SELECT s.id, s.status, s.created_at, us.display_name AS student, sj.name_vi, sj.name_en, s.question_text, ${LIST_COLUMNS}
     FROM submissions s JOIN students st ON st.id=s.student_id JOIN users us ON us.id=st.user_id JOIN subjects sj ON sj.id=s.subject_id
     ${LIST_JOINS}
     WHERE s.student_id = ANY($1::int[]) AND ($2::text[] IS NULL OR s.status = ANY($2::text[]))
     ORDER BY s.created_at DESC LIMIT 200`,
    [u.linkedStudentIds, statusFilter],
  );
  const students = await linkedStudents(u);
  const sid = pickStudentId(u, sp.student);
  const gradeId = sid ? await gradeOfStudent(sid) : null;
  return (
    <>
      <h1>{t("nav.review")}</h1>
      <p className="muted">{t("review.intro", { mode: t(`aimode.${await getSetting("ai_mode", "manual")}` as never) })}</p>
      <nav className="row" aria-label={t("review.filter")} style={{ marginBottom: "1rem" }}>
        {FILTERS.map((x) => (
          <Link key={x} href={`/admin/review?f=${x}`} className={`btn btn-small ${x === f ? "" : "btn-ghost"}`} aria-current={x === f ? "page" : undefined}>
            {t(`review.f_${x}` as never)}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <Empty>{t("review.empty")}</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>{t("field.student")}</th>
                <th>{t("field.subject")}</th>
                <th>{t("field.question")}</th>
                <th>{t("common.date")}</th>
                <th>{t("sv.col_ai_score")}</th>
                <th>{t("sv.col_parent_score")}</th>
                <th>{t("sv.col_parent")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/admin/review/${r.id}`}>#{r.id}</Link>
                  </td>
                  <td>{r.student}</td>
                  <td>{nameOf(r, locale)}</td>
                  <td>{r.question_text ? (r.question_text.length > 60 ? r.question_text.slice(0, 60) + "…" : r.question_text) : "—"}</td>
                  <td>{fmtDateTime(r.created_at, locale)}</td>
                  <td>
                    <AiScoreCell t={t} f={r} mayShowPending />
                  </td>
                  <td>
                    <ParentScoreCell f={r} />
                  </td>
                  <td>
                    <ParentDoneCell t={t} f={r} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {sid && gradeId && (
        <details className="card" style={{ marginTop: "1rem" }}>
          <summary>{t("review.submit_for_student", { name: students.find((s) => s.id === sid)?.display_name ?? "" })}</summary>
          <div style={{ marginTop: "1rem" }}>
            <ScanForm
              L={scanLabels(t)}
              isAdmin
              studentId={sid}
              subjects={(await subjectsForGrade(gradeId)).map((s) => ({ id: s.id, label: nameOf(s, locale) }))}
              topics={(await activeTopicsForGrade(gradeId)).map((x) => ({ id: x.id, subject_id: x.subject_id, label: nameOf(x, locale) }))}
              assignments={[]}
              maxPages={Number(await getSetting("max_pages", "10"))}
              maxMb={Number(await getSetting("max_upload_mb", "10"))}
            />
          </div>
        </details>
      )}
    </>
  );
}
