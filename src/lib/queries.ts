import { all, one } from "./db";
import type { CurrentUser } from "./auth";

export interface StudentInfo {
  id: number;
  user_id: number;
  username: string;
  display_name: string;
  active: boolean;
  grade_id: number;
  grade_vi: string;
  grade_en: string;
}

export async function linkedStudents(u: CurrentUser): Promise<StudentInfo[]> {
  if (!u.linkedStudentIds.length) return [];
  return all<StudentInfo>(
    `SELECT s.id, s.user_id, us.username, us.display_name, us.active, s.grade_id, g.name_vi AS grade_vi, g.name_en AS grade_en
     FROM students s JOIN users us ON us.id = s.user_id JOIN grades g ON g.id = s.grade_id
     WHERE s.id = ANY($1::int[]) ORDER BY us.display_name`,
    [u.linkedStudentIds],
  );
}

/** Choose the student an admin page is about: ?student=id if linked, else the first linked student. */
export function pickStudentId(u: CurrentUser, requested: string | undefined): number | null {
  const n = Number(requested);
  if (Number.isInteger(n) && u.linkedStudentIds.includes(n)) return n;
  return u.linkedStudentIds[0] ?? null;
}

export interface Named { id: number; name_vi: string; name_en: string }
export interface SubjectRow extends Named { code: string; grade_id: number }
export interface TopicRow extends Named { parent_id: number | null; curriculum_version_id: number; sort: number }

export async function subjectsForGrade(gradeId: number): Promise<SubjectRow[]> {
  return all<SubjectRow>("SELECT id, code, name_vi, name_en, grade_id FROM subjects WHERE grade_id = $1 ORDER BY id", [gradeId]);
}

export async function gradeOfStudent(studentId: number): Promise<number | null> {
  return (await one<{ grade_id: number }>("SELECT grade_id FROM students WHERE id = $1", [studentId]))?.grade_id ?? null;
}

/** Topics of the ACTIVE curriculum version of each subject in a grade. */
export async function activeTopicsForGrade(gradeId: number): Promise<(TopicRow & { subject_id: number })[]> {
  return all(
    `SELECT t.id, t.name_vi, t.name_en, t.parent_id, t.curriculum_version_id, t.sort, cv.subject_id
     FROM topics t JOIN curriculum_versions cv ON cv.id = t.curriculum_version_id AND cv.status = 'active'
     JOIN subjects s ON s.id = cv.subject_id WHERE s.grade_id = $1 ORDER BY cv.subject_id, t.sort, t.id`,
    [gradeId],
  );
}

export async function rubricsForGrade(gradeId: number): Promise<{ id: number; name: string; subject_id: number; max_score: number }[]> {
  return all("SELECT r.id, r.name, r.subject_id, r.max_score FROM rubrics r JOIN subjects s ON s.id = r.subject_id WHERE s.grade_id = $1 ORDER BY r.name", [gradeId]);
}

// ---------------------------------------------------------------- DASH-01 metrics (SQL only; accepted results only)

export interface StudentMetrics {
  open_tasks: number;
  overdue_tasks: number;
  done_tasks_7d: number;
  done_tasks_total: number;
  minutes_7d: number;
  accepted_count: number;
  avg_score_pct: number | null;
  pending_review: number;
}

export async function studentMetrics(studentId: number): Promise<StudentMetrics> {
  const r = await one<StudentMetrics>(
    `SELECT
       (SELECT COUNT(*) FROM assignments WHERE student_id=$1 AND status='todo')::int AS open_tasks,
       (SELECT COUNT(*) FROM assignments WHERE student_id=$1 AND status='todo' AND due_date < CURRENT_DATE)::int AS overdue_tasks,
       (SELECT COUNT(*) FROM assignments WHERE student_id=$1 AND status='done' AND completed_at >= now() - interval '7 days')::int AS done_tasks_7d,
       (SELECT COUNT(*) FROM assignments WHERE student_id=$1 AND status='done')::int AS done_tasks_total,
       (SELECT COALESCE(SUM(minutes_spent),0) FROM assignments WHERE student_id=$1 AND status='done' AND completed_at >= now() - interval '7 days')::int AS minutes_7d,
       (SELECT COUNT(*) FROM grading_results r JOIN submissions s ON s.id=r.submission_id WHERE s.student_id=$1 AND r.status='accepted')::int AS accepted_count,
       (SELECT ROUND(AVG(r.score / r.max_score * 100), 1) FROM grading_results r JOIN submissions s ON s.id=r.submission_id
          WHERE s.student_id=$1 AND r.status='accepted' AND r.score IS NOT NULL AND r.max_score > 0)::float AS avg_score_pct,
       (SELECT COUNT(*) FROM submissions WHERE student_id=$1 AND status IN ('queued','grading','awaiting_review'))::int AS pending_review`,
    [studentId],
  );
  return r!;
}

export interface SubjectTrend { subject_id: number; name_vi: string; name_en: string; avg_pct: number | null; n: number; last_30_pct: number | null; prev_30_pct: number | null }

export async function subjectTrends(studentId: number): Promise<SubjectTrend[]> {
  return all<SubjectTrend>(
    `SELECT sj.id AS subject_id, sj.name_vi, sj.name_en,
       ROUND(AVG(r.score / r.max_score * 100), 1)::float AS avg_pct,
       COUNT(r.id)::int AS n,
       ROUND(AVG(r.score / r.max_score * 100) FILTER (WHERE r.reviewed_at >= now() - interval '30 days'), 1)::float AS last_30_pct,
       ROUND(AVG(r.score / r.max_score * 100) FILTER (WHERE r.reviewed_at < now() - interval '30 days' AND r.reviewed_at >= now() - interval '60 days'), 1)::float AS prev_30_pct
     FROM subjects sj
     JOIN students st ON st.grade_id = sj.grade_id AND st.id = $1
     LEFT JOIN submissions s ON s.subject_id = sj.id AND s.student_id = $1
     LEFT JOIN grading_results r ON r.submission_id = s.id AND r.status = 'accepted' AND r.score IS NOT NULL AND r.max_score > 0
     GROUP BY sj.id ORDER BY sj.id`,
    [studentId],
  );
}

export interface TopicMastery { topic_id: number; name_vi: string; name_en: string; subject_id: number; avg_pct: number; evidence: number }

/** Topic mastery from accepted evidence only (superseded results are removed when a regrade is accepted). */
export async function topicMastery(studentId: number): Promise<TopicMastery[]> {
  return all<TopicMastery>(
    `SELECT t.id AS topic_id, t.name_vi, t.name_en, cv.subject_id, ROUND(AVG(m.score_pct),1)::float AS avg_pct, COUNT(*)::int AS evidence
     FROM mastery_evidence m JOIN topics t ON t.id = m.topic_id JOIN curriculum_versions cv ON cv.id = t.curriculum_version_id
     WHERE m.student_id = $1 GROUP BY t.id, cv.subject_id ORDER BY cv.subject_id, t.sort, t.id`,
    [studentId],
  );
}
