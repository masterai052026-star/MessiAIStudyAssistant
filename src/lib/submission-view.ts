// How a submission is shown in lists (owner request 2026-12-02), shared by admin Review and student Progress.
// Columns: "Điểm AI" · "Điểm phụ huynh" · "Phụ huynh" (Đã chấm / Chưa chấm). No mixed status column.
//   AI score     — newest automatic result (AI, or mock/deterministic in test modes), whatever its review state.
//   Parent score — the accepted result a parent confirmed or entered (reviewer set); auto-accepted results don't count.
// Pure — unit-tested in tests/unit/submission-view.test.ts.

export interface ListFacts {
  status: string; // submissions.status
  ai_score: number | null;
  ai_max: number | null;
  ai_status: string | null; // grading_results.status of that AI result
  parent_score: number | null;
  parent_max: number | null;
  parent_done: boolean; // an accepted result with a parent reviewer exists
}

export type AiCell = { kind: "score"; score: number; max: number | null } | { kind: "running" } | { kind: "hidden" } | { kind: "none" };

/** AI score cell. Students see a not-yet-reviewed AI score only when the visibility setting allows it (mode A). */
export function aiCell(f: ListFacts, mayShowPending: boolean): AiCell {
  if (f.ai_score !== null) {
    const visible = mayShowPending || f.parent_done || f.ai_status === "accepted";
    return visible ? { kind: "score", score: Number(f.ai_score), max: f.ai_max === null ? null : Number(f.ai_max) } : { kind: "hidden" };
  }
  if (f.status === "queued" || f.status === "grading") return { kind: "running" };
  return { kind: "none" };
}

export function parentDone(f: Pick<ListFacts, "parent_done">): boolean {
  return f.parent_done === true;
}

/** SQL pieces (alias s = submissions). */
export const LIST_JOINS = `LEFT JOIN LATERAL (SELECT x.score, x.max_score, x.status FROM grading_results x
       WHERE x.submission_id=s.id AND x.source NOT IN ('manual','override','self_check')
       ORDER BY x.revision DESC LIMIT 1) ai ON true
     LEFT JOIN grading_results par ON par.submission_id=s.id AND par.status='accepted' AND par.reviewer_id IS NOT NULL`;
export const LIST_COLUMNS =
  "ai.score::float AS ai_score, ai.max_score::float AS ai_max, ai.status AS ai_status, par.score::float AS parent_score, par.max_score::float AS parent_max, (par.id IS NOT NULL) AS parent_done";
