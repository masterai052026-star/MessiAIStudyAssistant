"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, exec, tx, getSetting } from "@/lib/db";
import { validateImport } from "@/lib/grading-core";
import { extractJsonObject, SETTING_ENABLED } from "@/lib/gemini";
import { DEFAULT_MAX_SCORE } from "@/lib/grading";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";

/** PLAN-01: the student marks their own task done (with optional study minutes) or reopens it. */
export async function completeTaskAction(f: FormData) {
  const u = await requireUser("student");
  const aid = Number(f.get("assignment_id"));
  const minutesRaw = String(f.get("minutes") ?? "").trim();
  const minutes = minutesRaw === "" ? null : Number(minutesRaw);
  const reopen = f.get("reopen") === "1";
  if (!Number.isInteger(aid) || (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 600))) redirect("/student/schedule?error=invalid_input");
  // Ownership enforced in the WHERE clause: a student can only touch their own tasks.
  const a = await one<{ id: number }>("SELECT id FROM assignments WHERE id=$1 AND student_id=$2", [aid, u.studentId ?? -1]);
  if (!a) redirect("/student/schedule?error=not_found");
  if (reopen) {
    await exec("UPDATE assignments SET status='todo', completed_at=NULL, minutes_spent=NULL WHERE id=$1", [aid]);
  } else {
    await exec("UPDATE assignments SET status='done', completed_at=now(), minutes_spent=$2 WHERE id=$1", [aid, minutes]);
  }
  await audit(u.userId, reopen ? "task.reopen" : "task.complete", "assignment", aid, { minutes });
  revalidatePath("/student/schedule");
  redirect("/student/schedule?ok=saved");
}

// ---------------------------------------------------------------- Self-check with Gemini skill (ADR-0004)

/**
 * The student pastes Gemini's reply. It is validated (schema, score bounds) and stored as a `self_check`
 * revision with status `pending_review`: the student sees it immediately, but it only counts after the parent accepts it.
 */
export async function selfCheckAction(f: FormData) {
  const u = await requireUser("student");
  const sid = Number(f.get("submission_id"));
  const back = `/student/grading?id=${Number.isInteger(sid) ? sid : ""}`;
  if ((await getSetting(SETTING_ENABLED, "false")) !== "true") redirect(`${back}&error=self_check_disabled`);
  const sub = await one<{ id: number; status: string; max_score: number | null }>(
    "SELECT s.id, s.status, r.max_score FROM submissions s LEFT JOIN rubrics r ON r.id=s.rubric_id WHERE s.id=$1 AND s.student_id=$2",
    [Number.isInteger(sid) ? sid : -1, u.studentId ?? -1],
  );
  if (!sub) redirect("/student/grading?error=not_found");
  const maxScore = sub.max_score ?? DEFAULT_MAX_SCORE;
  const v = validateImport(extractJsonObject(String(f.get("reply") ?? "")), maxScore);
  if (!v.ok) redirect(`${back}&error=import_${v.error}`);
  const payload = { ...v.value.payload, notes: ["gemini_self_check"] };
  await tx(async (c) => {
    // Only the latest self-check stays pending; earlier ones are kept as history.
    await exec("UPDATE grading_results SET status='superseded' WHERE submission_id=$1 AND source='self_check' AND status='pending_review'", [sub.id], c);
    const rev = await one<{ n: number }>("SELECT COALESCE(MAX(revision),0)+1 AS n FROM grading_results WHERE submission_id=$1", [sub.id], c);
    await exec(
      `INSERT INTO grading_results (submission_id, revision, source, status, score, max_score, provisional, confidence, payload)
       VALUES ($1,$2,'self_check','pending_review',$3,$4,true,'low',$5)`,
      [sub.id, rev!.n, v.value.score, maxScore, JSON.stringify(payload)],
      c,
    );
    await exec("UPDATE submissions SET status='awaiting_review', updated_at=now() WHERE id=$1 AND status IN ('queued','failed','awaiting_review')", [sub.id], c);
    await audit(u.userId, "grading.self_check", "submission", sub.id, { score: v.value.score }, c);
  });
  revalidatePath("/student/grading");
  redirect(`${back}&ok=self_checked`);
}

/** Audit that the student opened Gemini for one of their own submissions (data may leave the app). */
export async function logStudentGeminiOpenAction(submissionId: number) {
  const u = await requireUser("student");
  const sub = await one("SELECT 1 FROM submissions WHERE id=$1 AND student_id=$2", [submissionId, u.studentId ?? -1]);
  if (sub) await audit(u.userId, "grading.gemini_opened", "submission", submissionId);
}
