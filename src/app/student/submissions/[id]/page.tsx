import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { one, all, getSetting } from "@/lib/db";
import { SETTING_ENABLED } from "@/lib/gemini";
import { getVisibility, studentSeesPending } from "@/lib/result-visibility";
import { stepSummary } from "@/lib/gemini";
import { StatusBadge, BackLink, fmtDateTime, fmtScore } from "@/components/ui";
import { StatusPoller } from "@/components/StatusPoller";
import { ResultView } from "@/components/ResultView";
import type { ResultRow } from "@/lib/grading";

export default async function StudentSubmission({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser("student");
  const { t, locale } = await getT();
  const id = Number((await params).id);
  // Ownership enforced in SQL.
  const s = await one<{ id: number; status: string; question_text: string | null; clarification_note: string | null; created_at: Date; name_vi: string; name_en: string }>(
    "SELECT s.id, s.status, s.question_text, s.clarification_note, s.created_at, sj.name_vi, sj.name_en FROM submissions s JOIN subjects sj ON sj.id=s.subject_id WHERE s.id=$1 AND s.student_id=$2",
    [Number.isInteger(id) ? id : -1, u.studentId],
  );
  if (!s) notFound();
  const pages = await all<{ id: number; page_no: number; mime: string; deleted: boolean }>("SELECT id, page_no, mime, deleted_at IS NOT NULL AS deleted FROM submission_pages WHERE submission_id=$1 ORDER BY page_no", [s.id]);
  // Students see the ACCEPTED result; in mode A (show_pending) also the latest AI draft, clearly labelled.
  const accepted = await one<ResultRow>("SELECT * FROM grading_results WHERE submission_id=$1 AND status='accepted'", [s.id]);
  const aiDraft =
    !accepted && studentSeesPending(await getVisibility())
      ? await one<ResultRow>("SELECT * FROM grading_results WHERE submission_id=$1 AND source='ai' AND status='pending_review' ORDER BY revision DESC LIMIT 1", [s.id])
      : undefined;
  const draftSteps = aiDraft ? stepSummary(aiDraft.payload.steps) : null;
  const statusLabels = Object.fromEntries(["queued", "grading", "awaiting_review", "accepted", "failed", "needs_clarification"].map((k) => [k, t(`status.${k}` as never)]));
  return (
    <>
      <BackLink href="/student/progress">{t("nav.progress")}</BackLink>
      <div className="spread">
        <h1>
          {t("submission.title", { id: s.id })} · {nameOf(s, locale)}
        </h1>
        <StatusBadge t={t} status={s.status} />
      </div>
      <p className="muted">{fmtDateTime(s.created_at, locale)}</p>
      <StatusPoller submissionId={s.id} initial={s.status} labels={statusLabels} />
      {(await getSetting(SETTING_ENABLED, "false")) === "true" && (
        <p>
          <Link className="btn btn-secondary btn-small" href={`/student/grading?id=${s.id}`}>
            {t("selfcheck.with_gemini")} →
          </Link>
        </p>
      )}
      {s.status === "needs_clarification" && (
        <div className="flash flash-warn" role="alert">
          {s.clarification_note === "missing_question" ? t("submission.missing_question") : t("submission.clarify_note", { note: s.clarification_note ?? "" })}
        </div>
      )}
      {s.status === "awaiting_review" && !aiDraft && <p className="flash flash-warn">{t("submission.waiting_parent")}</p>}
      {aiDraft && draftSteps && (
        <section className="card result-box">
          <div className="spread">
            <h2 style={{ margin: 0 }}>{t("vis.draft_title")}</h2>
            <strong className="score-big">{aiDraft.score === null ? t("selfcheck.no_score") : fmtScore(aiDraft.score, aiDraft.max_score)}</strong>
          </div>
          <div className="row" style={{ margin: "0.5rem 0" }}>
            <span className="badge badge-accepted">{t("selfcheck.right_n", { n: draftSteps.right })}</span>
            <span className="badge badge-failed">{t("selfcheck.wrong_n", { n: draftSteps.wrong })}</span>
            <span className="badge badge-awaiting_review">{t("vis.not_reviewed")}</span>
          </div>
          <ResultView t={t} r={aiDraft} />
        </section>
      )}
      <section className="card">
        <h2>{t("field.question")}</h2>
        <p className="pre">{s.question_text || "—"}</p>
      </section>
      {accepted && (
        <section className="card">
          <div className="spread">
            <h2>{t("submission.result")}</h2>
            <strong>{fmtScore(accepted.score, accepted.max_score)}</strong>
          </div>
          <ResultView t={t} r={accepted} />
        </section>
      )}
      <section className="card">
        <h2>{t("submission.pages")}</h2>
        <div className="pages">
          {pages.map((p) => (
            <a key={p.id} href={p.deleted ? undefined : `/api/files/${p.id}`} target="_blank" rel="noopener" className="page-tile">
              {p.deleted ? <div className="pdf media-deleted-tile">{t("media.file_deleted")}</div> : p.mime === "application/pdf" ? <div className="pdf">PDF</div> : <img src={`/api/files/${p.id}`} alt={`${t("scan.page")} ${p.page_no}`} />}
              <span>
                {t("scan.page")} {p.page_no}
              </span>
            </a>
          ))}
        </div>
      </section>
    </>
  );
}
