import type { T } from "@/i18n/server";
import type { ResultRow } from "@/lib/grading";
import type { MsgKey } from "@/i18n/messages";
import { messages } from "@/i18n/messages";

/** Renders a structured grading payload as plain text nodes (never raw AI HTML — FB-01). */
export function ResultView({ t, r }: { t: T; r: ResultRow }) {
  const p = r.payload;
  const note = (n: string) => {
    const k = `note.${n}`;
    return k in messages.vi ? t(k as MsgKey) : n;
  };
  return (
    <div>
      <p className="muted">
        {t("result.source")}: {t(`source.${r.source}` as MsgKey)} · {t("result.confidence")}: {r.confidence ? t(`confidence.${r.confidence}` as MsgKey) : "—"}
        {r.provisional ? ` · ${t("result.provisional")}` : ""}
      </p>
      {p.extracted_answer && (
        <p>
          <strong>{t("result.extracted_answer")}:</strong> <span className="pre">{p.extracted_answer}</span>
        </p>
      )}
      {p.steps.length > 0 && (
        <>
          <h3>{t("result.steps")}</h3>
          <ol>
            {p.steps.map((s, i) => (
              <li key={i}>
                <span aria-label={s.correct === true ? t("result.correct") : s.correct === false ? t("result.incorrect") : t("result.undetermined")}>
                  {s.correct === true ? "✔" : s.correct === false ? "✘" : "?"}
                </span>{" "}
                {s.description === "final_answer" ? t("result.final_answer") : s.description}
                {s.evidence ? <span className="muted"> — {s.evidence}</span> : null}
              </li>
            ))}
          </ol>
        </>
      )}
      {p.error_type && (
        <p>
          <strong>{t("result.error_type")}:</strong> {p.error_type === "final_answer_mismatch" ? t("result.final_answer_mismatch") : p.error_type}
        </p>
      )}
      {p.explanation && (
        <p className="pre">
          <strong>{t("result.explanation")}:</strong> {p.explanation}
        </p>
      )}
      {p.suggested_exercise && (
        <p className="pre">
          <strong>{t("result.suggested_exercise")}:</strong> {p.suggested_exercise}
        </p>
      )}
      {p.evidence_page && (
        <p className="muted">
          {t("result.evidence_page")}: {p.evidence_page}
        </p>
      )}
      {p.notes.length > 0 && (
        <ul className="muted">
          {p.notes.map((n) => (
            <li key={n}>{note(n)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
