import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { one, all } from "@/lib/db";
import { resultsFor, DEFAULT_MAX_SCORE } from "@/lib/grading";
import { Flash, StatusBadge, BackLink, fmtDateTime, fmtScore } from "@/components/ui";
import { ResultView } from "@/components/ResultView";
import { StatusPoller } from "@/components/StatusPoller";
import { acceptAction, overrideAction, importAction, clarifyAction, regradeAction, retryAction } from "@/app/actions/review";

/** GRD-02/03: parent review — evidence, all revisions, accept / override / import / clarify / regrade. */
export default async function ReviewDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const u = await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const id = Number((await params).id);
  const s = await one<{
    id: number; student_id: number; status: string; question_text: string | null; answer_key: string | null; student_answer_text: string | null;
    clarification_note: string | null; created_at: Date; student: string; name_vi: string; name_en: string; topic_vi: string | null; topic_en: string | null;
    rubric_name: string | null; max_score: number | null; criteria: { name: string; points: number }[] | null; assignment_title: string | null;
  }>(
    `SELECT s.*, us.display_name AS student, sj.name_vi, sj.name_en, tp.name_vi AS topic_vi, tp.name_en AS topic_en,
       r.name AS rubric_name, r.max_score, r.criteria, a.title AS assignment_title
     FROM submissions s JOIN students st ON st.id=s.student_id JOIN users us ON us.id=st.user_id JOIN subjects sj ON sj.id=s.subject_id
     LEFT JOIN topics tp ON tp.id=s.topic_id LEFT JOIN rubrics r ON r.id=s.rubric_id LEFT JOIN assignments a ON a.id=s.assignment_id
     WHERE s.id=$1`,
    [Number.isInteger(id) ? id : -1],
  );
  if (!s || !u.linkedStudentIds.includes(s.student_id)) notFound();
  const pages = await all<{ id: number; page_no: number; mime: string; size_bytes: number; deleted: boolean }>("SELECT id, page_no, mime, size_bytes, deleted_at IS NOT NULL AS deleted FROM submission_pages WHERE submission_id=$1 ORDER BY page_no", [s.id]);
  const results = await resultsFor(s.id);
  const jobs = await all<{ id: number; status: string; mode: string; attempts: number; error: string | null; created_at: Date }>(
    "SELECT id, status, mode, attempts, error, created_at FROM grading_jobs WHERE submission_id=$1 ORDER BY id DESC",
    [s.id],
  );
  const max = s.max_score ?? DEFAULT_MAX_SCORE;
  const pending = results.find((r) => r.status === "pending_review");
  const statusLabels = Object.fromEntries(["queued", "grading", "awaiting_review", "accepted", "failed", "needs_clarification"].map((k) => [k, t(`status.${k}` as never)]));

  return (
    <>
      <BackLink href="/admin/review">{t("nav.review")}</BackLink>
      <div className="spread">
        <h1>
          {t("submission.title", { id: s.id })} · {s.student}
        </h1>
        <StatusBadge t={t} status={s.status} />
      </div>
      <StatusPoller submissionId={s.id} initial={s.status} labels={statusLabels} />
      <Flash t={t} sp={sp} />

      <div className="grid">
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("review.context")}</h2>
          <p>
            <strong>{t("field.subject")}:</strong> {nameOf(s, locale)}
            {s.topic_vi && ` · ${locale === "en" ? s.topic_en : s.topic_vi}`}
          </p>
          {s.assignment_title && (
            <p>
              <strong>{t("nav.assignments")}:</strong> {s.assignment_title}
            </p>
          )}
          <p className="muted">{fmtDateTime(s.created_at, locale)}</p>
          <h3>{t("field.question")}</h3>
          <p className="pre">{s.question_text || <em className="muted">{t("review.no_question")}</em>}</p>
          <h3>{t("field.answer_key")}</h3>
          <p className="pre">{s.answer_key || <em className="muted">{t("review.no_answer_key")}</em>}</p>
          <h3>{t("review.typed_answer")}</h3>
          <p className="pre">{s.student_answer_text || "—"}</p>
          <h3>{t("field.rubric")}</h3>
          {s.criteria ? (
            <ul>
              {s.criteria.map((c, i) => (
                <li key={i}>
                  {c.name}: {c.points}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">{t("review.default_rubric", { n: DEFAULT_MAX_SCORE })}</p>
          )}
        </section>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("submission.pages")}</h2>
          {pages.map((p) => (
            <figure key={p.id} style={{ margin: "0 0 1rem" }}>
              {p.deleted ? (
                <div className="media-deleted">{t("media.file_deleted")}</div>
              ) : p.mime === "application/pdf" ? (
                <a className="btn btn-secondary" href={`/api/files/${p.id}`} target="_blank" rel="noopener">
                  PDF — {t("scan.page")} {p.page_no}
                </a>
              ) : (
                <a href={`/api/files/${p.id}`} target="_blank" rel="noopener">
                  <img className="evidence-img" src={`/api/files/${p.id}`} alt={`${t("scan.page")} ${p.page_no}`} />
                </a>
              )}
              <figcaption className="muted">
                {t("scan.page")} {p.page_no} · {Math.round(p.size_bytes / 1024)} KB
              </figcaption>
            </figure>
          ))}
        </section>
      </div>

      {pending && (
        <section className="card" style={{ borderColor: "var(--warn)" }}>
          <div className="spread">
            <h2 style={{ marginTop: 0 }}>{t("review.pending_result", { rev: pending.revision })}</h2>
            <strong>{fmtScore(pending.score, pending.max_score)}</strong>
          </div>
          <ResultView t={t} r={pending} />
          {pending.score !== null ? (
            <form action={acceptAction} className="inline">
              <input type="hidden" name="submission_id" value={s.id} />
              <input type="hidden" name="result_id" value={pending.id} />
              <label style={{ flex: "1 1 260px" }}>
                {t("review.reason_optional")}
                <input name="reason" maxLength={500} />
              </label>
              <button className="btn" type="submit">
                {t("review.accept")}
              </button>
            </form>
          ) : (
            <p className="flash flash-warn">{t("review.no_score_cannot_accept")}</p>
          )}
        </section>
      )}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>{results.some((r) => r.status === "accepted") ? t("review.override") : t("review.manual_grade")}</h2>
        <form action={overrideAction} className="stack" style={{ maxWidth: "none" }}>
          <input type="hidden" name="submission_id" value={s.id} />
          <div className="grid">
            <label>
              {t("field.score")} (0–{max})
              <input name="score" required inputMode="decimal" pattern="[0-9]+([.,][0-9]+)?" defaultValue={pending?.score ?? ""} />
            </label>
            <label>
              {t("result.evidence_page")}
              <input name="evidence_page" type="number" min={1} max={pages.length || 1} />
            </label>
            <label>
              {t("result.error_type")}
              <input name="error_type" maxLength={200} defaultValue={pending?.payload.error_type ?? ""} />
            </label>
          </div>
          <label>
            {t("result.extracted_answer")}
            <input name="extracted_answer" maxLength={2000} defaultValue={pending?.payload.extracted_answer ?? s.student_answer_text ?? ""} />
          </label>
          <label>
            {t("result.steps")}
            <span className="hint">{t("review.steps_hint")}</span>
            <textarea name="steps" maxLength={8000} />
          </label>
          <label>
            {t("result.explanation")}
            <textarea name="explanation" maxLength={4000} />
          </label>
          <label>
            {t("result.suggested_exercise")}
            <textarea name="suggested_exercise" maxLength={4000} />
          </label>
          <label>
            {t("review.reason")}
            <input name="reason" required maxLength={500} />
          </label>
          <button className="btn" type="submit">
            {t("review.save_accept")}
          </button>
        </form>
      </section>

      <div className="grid">
        <details className="card">
          <summary>{t("review.import")}</summary>
          <p className="muted">{t("review.import_hint")}</p>
          <pre className="pre muted" style={{ fontSize: "0.8rem" }}>
            {`{"score": 8, "extracted_answer": "...", "steps": [{"description": "...", "correct": true, "evidence": "page 1"}], "error_type": null, "explanation": "...", "suggested_exercise": "...", "evidence_page": 1}`}
          </pre>
          <form action={importAction} className="stack">
            <input type="hidden" name="submission_id" value={s.id} />
            <label>
              JSON
              <textarea name="json" required maxLength={20000} />
            </label>
            <label>
              {t("review.reason")}
              <input name="reason" maxLength={500} />
            </label>
            <button className="btn btn-secondary" type="submit">
              {t("review.import_submit")}
            </button>
          </form>
        </details>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("review.other_actions")}</h2>
          <form action={clarifyAction} className="stack">
            <input type="hidden" name="submission_id" value={s.id} />
            <label>
              {t("review.clarify_note")}
              <input name="note" required maxLength={500} />
            </label>
            <button className="btn btn-secondary" type="submit">
              {t("review.request_clarification")}
            </button>
          </form>
          <form action={regradeAction} style={{ marginTop: "0.75rem" }}>
            <input type="hidden" name="submission_id" value={s.id} />
            <button className="btn btn-ghost" type="submit">
              {t("review.regrade")}
            </button>
          </form>
        </section>
      </div>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>{t("review.history")}</h2>
        {results.length === 0 ? (
          <p className="empty">{t("review.no_results")}</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("review.revision")}</th>
                  <th>{t("result.source")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("field.score")}</th>
                  <th>{t("review.reviewer")}</th>
                  <th>{t("review.reason")}</th>
                  <th>{t("common.date")}</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.id}>
                    <td>{r.revision}</td>
                    <td>{t(`source.${r.source}` as never)}</td>
                    <td>
                      <StatusBadge t={t} status={r.status} />
                    </td>
                    <td>{fmtScore(r.score, r.max_score)}</td>
                    <td>{r.reviewer_name ?? "—"}</td>
                    <td>{r.reason ?? "—"}</td>
                    <td>
                      {fmtDateTime(r.created_at, locale)}
                      {r.reviewed_at && <div className="muted">✔ {fmtDateTime(r.reviewed_at, locale)}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <h3>{t("review.jobs")}</h3>
        {jobs.length === 0 ? (
          <p className="empty">{s.status === "needs_clarification" ? t("submission.missing_question") : "—"}</p>
        ) : (
          <ul>
            {jobs.map((j) => (
              <li key={j.id} className="row">
                <span>
                  #{j.id} · {t(`aimode.${j.mode}` as never)} · <StatusBadge t={t} status={j.status} /> · {t("review.attempts", { n: j.attempts })}
                  {j.error && <span className="muted"> · {t(`jobErr.${j.error}` as never) === `jobErr.${j.error}` ? j.error : t(`jobErr.${j.error}` as never)}</span>}
                </span>
                {j.status === "failed" && (
                  <form action={retryAction}>
                    <input type="hidden" name="submission_id" value={s.id} />
                    <input type="hidden" name="job_id" value={j.id} />
                    <button className="btn btn-ghost btn-small" type="submit">
                      {t("review.retry")}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {s.clarification_note && s.status === "needs_clarification" && <p className="muted">{t("submission.clarify_note", { note: s.clarification_note === "missing_question" ? t("submission.missing_question") : s.clarification_note })}</p>}
      </section>
    </>
  );
}
