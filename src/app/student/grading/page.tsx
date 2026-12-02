import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all, one, getSetting } from "@/lib/db";
import { DEFAULT_MAX_SCORE, type ResultRow } from "@/lib/grading";
import { SETTING_ENABLED, SETTING_SKILL, SETTING_TRIGGER, skillSettingFor, pickSkill, toTrigger, buildSelfCheckPrompt, stepSummary } from "@/lib/gemini";
import { labelsFor } from "@/lib/scan-labels";
import { Flash, Empty, StatusBadge, fmtDateTime, fmtScore } from "@/components/ui";
import { ResultView } from "@/components/ResultView";
import { GeminiPanel } from "@/components/GeminiPanel";
import { selfCheckAction } from "@/app/actions/student";

/** Student self-check: send own homework to the family's Gemini skill and see right/wrong per step (ADR-0004). */
export default async function StudentGradingPage({ searchParams }: { searchParams: Promise<{ id?: string; ok?: string; error?: string }> }) {
  const u = await requireUser("student");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const enabled = (await getSetting(SETTING_ENABLED, "false")) === "true";

  const subs = await all<{ id: number; status: string; created_at: Date; name_vi: string; name_en: string; question_text: string | null }>(
    `SELECT s.id, s.status, s.created_at, sj.name_vi, sj.name_en, s.question_text
     FROM submissions s JOIN subjects sj ON sj.id=s.subject_id
     WHERE s.student_id=$1 ORDER BY s.created_at DESC LIMIT 50`,
    [u.studentId],
  );
  const wanted = Number(sp.id);
  const selectedId = Number.isInteger(wanted) && wanted > 0 ? wanted : subs[0]?.id;
  // Ownership enforced in SQL.
  const sub = selectedId
    ? await one<{
        id: number; status: string; question_text: string | null; student_answer_text: string | null; subject_code: string;
        name_vi: string; name_en: string; topic_vi: string | null; topic_en: string | null; criteria: { name: string; points: number }[] | null; max_score: number | null;
      }>(
        `SELECT s.id, s.status, s.question_text, s.student_answer_text, sj.code AS subject_code, sj.name_vi, sj.name_en,
           tp.name_vi AS topic_vi, tp.name_en AS topic_en, r.criteria, r.max_score
         FROM submissions s JOIN subjects sj ON sj.id=s.subject_id LEFT JOIN topics tp ON tp.id=s.topic_id LEFT JOIN rubrics r ON r.id=s.rubric_id
         WHERE s.id=$1 AND s.student_id=$2`,
        [selectedId, u.studentId],
      )
    : undefined;
  const pages = sub ? await all<{ id: number; page_no: number; mime: string }>("SELECT id, page_no, mime FROM submission_pages WHERE submission_id=$1 AND deleted_at IS NULL ORDER BY page_no", [sub.id]) : [];
  // Student sees: their latest self-check (pending) and the parent-accepted result. Other drafts stay with the parent.
  const selfCheck = sub ? await one<ResultRow>("SELECT * FROM grading_results WHERE submission_id=$1 AND source='self_check' AND status IN ('pending_review','accepted') ORDER BY revision DESC LIMIT 1", [sub.id]) : undefined;
  const accepted = sub ? await one<ResultRow>("SELECT * FROM grading_results WHERE submission_id=$1 AND status='accepted'", [sub.id]) : undefined;
  const maxScore = sub?.max_score ?? DEFAULT_MAX_SCORE;
  const trigger = toTrigger(await getSetting(SETTING_TRIGGER, "/"));
  const skill = sub ? pickSkill(await getSetting(SETTING_SKILL), await getSetting(skillSettingFor(sub.subject_code))) : null;

  return (
    <>
      <div className="page-head">
        <h1>{t("nav.grading")}</h1>
        <p>{t("selfcheck.intro")}</p>
      </div>
      <Flash t={t} sp={sp} />
      {!enabled && <p className="flash flash-warn">{t("selfcheck.disabled")}</p>}

      <div className="grading-layout">
        <nav className="card grading-queue" aria-label={t("selfcheck.my_work")}>
          <h2>{t("selfcheck.my_work")}</h2>
          {subs.length === 0 ? (
            <>
              <Empty>{t("progress.no_submissions")}</Empty>
              <Link className="btn btn-small" href="/student/scan">
                {t("nav.scan")}
              </Link>
            </>
          ) : (
            <ul>
              {subs.map((q) => (
                <li key={q.id}>
                  <Link href={`/student/grading?id=${q.id}`} aria-current={q.id === sub?.id ? "page" : undefined} className={q.id === sub?.id ? "active" : undefined}>
                    <span className="spread">
                      <strong>
                        #{q.id} · {nameOf(q, locale)}
                      </strong>
                      <StatusBadge t={t} status={q.status} />
                    </span>
                    <span className="muted">{fmtDateTime(q.created_at, locale)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </nav>

        {!sub ? (
          <section className="card">
            <Empty>{selectedId ? t("err.not_found") : t("selfcheck.pick")}</Empty>
          </section>
        ) : (
          <>
            <section className="card">
              <h2>
                {t("submission.title", { id: sub.id })} · {nameOf(sub, locale)}
              </h2>
              {sub.topic_vi && <p className="muted">{locale === "en" ? sub.topic_en : sub.topic_vi}</p>}
              <h3>{t("field.question")}</h3>
              <p className="pre">{sub.question_text || "—"}</p>
              <div className="pages" style={{ marginTop: "0.75rem" }}>
                {pages.map((p) => (
                  <a key={p.id} href={`/api/files/${p.id}`} target="_blank" rel="noopener" className="page-tile">
                    {p.mime === "application/pdf" ? <div className="pdf">PDF</div> : <img src={`/api/files/${p.id}`} alt={`${t("scan.page")} ${p.page_no}`} />}
                    <span>
                      {t("scan.page")} {p.page_no}
                    </span>
                  </a>
                ))}
              </div>

              {selfCheck && <SelfCheckResult t={t} r={selfCheck} />}
              {accepted && (
                <div className="result-box result-official">
                  <div className="spread">
                    <h3>{t("selfcheck.official")}</h3>
                    <strong className="score-big">{fmtScore(accepted.score, accepted.max_score)}</strong>
                  </div>
                  <ResultView t={t} r={accepted} />
                </div>
              )}
            </section>

            <section className="card">
              <h2>{t("selfcheck.with_gemini")}</h2>
              {enabled ? (
                <>
                  <GeminiPanel
                    submissionId={sub.id}
                    skillCall={skill ? `${trigger}${skill}` : null}
                    pages={pages}
                    L={labelsFor(t, "gemui")}
                    prompt={buildSelfCheckPrompt({
                      skill,
                      trigger,
                      subject: sub.name_en,
                      topic: sub.topic_en,
                      question: sub.question_text,
                      answerKey: null, // never reveal the parent's answer key to the student
                      studentAnswer: sub.student_answer_text,
                      criteria: sub.criteria,
                      maxScore,
                      pageCount: pages.length,
                      language: u.aiLanguage,
                    })}
                  />
                  <form action={selfCheckAction} className="stack" style={{ marginTop: "1rem", maxWidth: "none" }}>
                    <input type="hidden" name="submission_id" value={sub.id} />
                    <label>
                      {t("selfcheck.paste")}
                      <span className="hint">{t("selfcheck.paste_hint")}</span>
                      <textarea name="reply" required maxLength={30000} rows={8} spellCheck={false} />
                    </label>
                    <button className="btn" type="submit">
                      {t("selfcheck.submit")}
                    </button>
                  </form>
                  <p className="muted" style={{ marginTop: "0.75rem" }}>
                    {t("selfcheck.privacy")}
                  </p>
                </>
              ) : (
                <Empty>{t("selfcheck.disabled")}</Empty>
              )}
            </section>
          </>
        )}
      </div>
    </>
  );
}

/** Kid-friendly summary: how many steps right/wrong, score, hints. Clearly labelled as not yet confirmed by the parent. */
function SelfCheckResult({ t, r }: { t: Awaited<ReturnType<typeof getT>>["t"]; r: ResultRow }) {
  const sum = stepSummary(r.payload.steps);
  return (
    <div className="result-box">
      <div className="spread">
        <h3>{t("selfcheck.result")}</h3>
        <strong className="score-big">{r.score === null ? t("selfcheck.no_score") : fmtScore(r.score, r.max_score)}</strong>
      </div>
      <div className="row" style={{ margin: "0.4rem 0 0.6rem" }}>
        <span className="badge badge-accepted">{t("selfcheck.right_n", { n: sum.right })}</span>
        <span className="badge badge-failed">{t("selfcheck.wrong_n", { n: sum.wrong })}</span>
        {sum.unknown > 0 && <span className="badge badge-awaiting_review">{t("selfcheck.unknown_n", { n: sum.unknown })}</span>}
        <span className="badge badge-muted">{r.status === "accepted" ? t("selfcheck.confirmed") : t("selfcheck.not_confirmed")}</span>
      </div>
      <ResultView t={t} r={r} />
    </div>
  );
}
