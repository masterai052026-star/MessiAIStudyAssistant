// Learning progress per subject over each submission (REP-01 / LRN-01 subset). Accepted results only.
import { all, one } from "./db";

export const PERIODS = [7, 30, 90, 365, 0] as const; // 0 = all time
export type Period = (typeof PERIODS)[number];
export const toPeriod = (v: string | undefined): Period => {
  const n = Number(v);
  return (PERIODS as readonly number[]).includes(n) ? (n as Period) : 30;
};

const since = (days: Period) => (days === 0 ? "1900-01-01" : new Date(Date.now() - days * 86400_000).toISOString());

export interface SubjectProgress {
  subject_id: number;
  name_vi: string;
  name_en: string;
  submitted: number;
  graded: number;
  avg_pct: number | null;
  points: { at: string; pct: number; submission_id: number }[];
}

/** One entry per subject (of the student's grade) with the time series of accepted scores in the period. */
export async function subjectProgress(studentId: number, days: Period): Promise<SubjectProgress[]> {
  const rows = await all<SubjectProgress & { points: SubjectProgress["points"] | null }>(
    `SELECT sj.id AS subject_id, sj.name_vi, sj.name_en,
       (SELECT COUNT(*) FROM submissions s WHERE s.student_id=$1 AND s.subject_id=sj.id AND s.created_at >= $2)::int AS submitted,
       COUNT(r.id)::int AS graded,
       ROUND(AVG(r.score / r.max_score * 100), 1)::float AS avg_pct,
       json_agg(json_build_object('at', to_char(COALESCE(r.reviewed_at, r.created_at), 'YYYY-MM-DD'), 'pct', ROUND(r.score / r.max_score * 100, 1), 'submission_id', s.id)
                ORDER BY COALESCE(r.reviewed_at, r.created_at)) FILTER (WHERE r.id IS NOT NULL) AS points
     FROM subjects sj
     JOIN students st ON st.id=$1 AND st.grade_id=sj.grade_id
     LEFT JOIN submissions s ON s.subject_id=sj.id AND s.student_id=$1 AND s.created_at >= $2
     LEFT JOIN grading_results r ON r.submission_id=s.id AND r.status='accepted' AND r.score IS NOT NULL AND r.max_score > 0
     GROUP BY sj.id ORDER BY sj.id`,
    [studentId, since(days)],
  );
  return rows.map((r) => ({ ...r, points: (r.points ?? []).map((p) => ({ ...p, pct: Number(p.pct) })) }));
}

/** Trend: mean of the last 3 accepted scores minus mean of the 3 before (null if not enough data). */
export function trendOf(points: { pct: number }[]): number | null {
  if (points.length < 4) return null;
  const last = points.slice(-3);
  const prev = points.slice(-6, -3);
  const mean = (a: { pct: number }[]) => a.reduce((x, p) => x + p.pct, 0) / a.length;
  return Math.round((mean(last) - mean(prev)) * 10) / 10;
}

export async function stepTotals(studentId: number, days: Period): Promise<{ right: number; wrong: number; unclear: number }> {
  return (await one<{ right: number; wrong: number; unclear: number }>(
    `SELECT COUNT(*) FILTER (WHERE st->>'correct' = 'true')::int AS right,
            COUNT(*) FILTER (WHERE st->>'correct' = 'false')::int AS wrong,
            COUNT(*) FILTER (WHERE st->>'correct' IS NULL)::int AS unclear
     FROM submissions s JOIN grading_results r ON r.submission_id=s.id AND r.status='accepted'
     CROSS JOIN LATERAL jsonb_array_elements(COALESCE(r.payload->'steps','[]'::jsonb)) st
     WHERE s.student_id=$1 AND s.created_at >= $2`,
    [studentId, since(days)],
  ))!;
}

/** Most frequent error types (as written by the grader/parent) per subject. */
export async function commonErrors(studentId: number, days: Period, limit = 8): Promise<{ error_type: string; name_vi: string; name_en: string; n: number }[]> {
  return all(
    `SELECT lower(trim(r.payload->>'error_type')) AS error_type, sj.name_vi, sj.name_en, COUNT(*)::int AS n
     FROM submissions s JOIN grading_results r ON r.submission_id=s.id AND r.status='accepted' JOIN subjects sj ON sj.id=s.subject_id
     WHERE s.student_id=$1 AND s.created_at >= $2 AND COALESCE(trim(r.payload->>'error_type'),'') <> ''
     GROUP BY 1, sj.id ORDER BY n DESC, error_type LIMIT $3`,
    [studentId, since(days), limit],
  );
}

/** Topics whose accepted average is below the threshold: candidates for review. */
export async function weakTopics(studentId: number, threshold = 70): Promise<{ topic_id: number; name_vi: string; name_en: string; avg_pct: number; evidence: number }[]> {
  return all(
    `SELECT t.id AS topic_id, t.name_vi, t.name_en, ROUND(AVG(m.score_pct),1)::float AS avg_pct, COUNT(*)::int AS evidence
     FROM mastery_evidence m JOIN topics t ON t.id=m.topic_id WHERE m.student_id=$1
     GROUP BY t.id HAVING AVG(m.score_pct) < $2 ORDER BY AVG(m.score_pct) ASC LIMIT 10`,
    [studentId, threshold],
  );
}

/** Latest accepted feedback with suggestions (what to practise next). */
export async function recentFeedback(studentId: number, limit = 6): Promise<{ submission_id: number; name_vi: string; name_en: string; score: number; max_score: number; explanation: string | null; suggested_exercise: string | null; at: Date }[]> {
  return all(
    `SELECT s.id AS submission_id, sj.name_vi, sj.name_en, r.score::float AS score, r.max_score::float AS max_score,
       r.payload->>'explanation' AS explanation, r.payload->>'suggested_exercise' AS suggested_exercise, COALESCE(r.reviewed_at, r.created_at) AS at
     FROM submissions s JOIN grading_results r ON r.submission_id=s.id AND r.status='accepted' JOIN subjects sj ON sj.id=s.subject_id
     WHERE s.student_id=$1 ORDER BY COALESCE(r.reviewed_at, r.created_at) DESC LIMIT $2`,
    [studentId, limit],
  );
}
