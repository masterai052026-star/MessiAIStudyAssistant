"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one } from "@/lib/db";
import { requireUser, assertStudentAccess } from "@/lib/auth";
import { acceptResult, overrideResult, requestClarification, regrade, retryJob } from "@/lib/grading";
import { validateImport, type GradingPayload } from "@/lib/grading-core";
import { extractJsonObject } from "@/lib/gemini";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

async function guard(f: FormData) {
  const u = await requireUser("admin");
  const sid = Number(s(f, "submission_id"));
  if (!Number.isInteger(sid) || sid <= 0) redirect("/admin/review?error=invalid_input");
  const sub = await one<{ student_id: number }>("SELECT student_id FROM submissions WHERE id=$1", [sid]);
  if (!sub) redirect("/admin/review?error=not_found");
  assertStudentAccess(u, sub.student_id);
  const back = `/admin/review/${sid}`;
  return { u, sid, back, q: "?" };
}

/** Map known domain errors to flash codes; rethrow anything else. */
function code(e: unknown): string {
  const m = e instanceof Error ? e.message : "";
  return ["result_not_pending", "score_required", "score_out_of_bounds", "reason_required", "not_found"].includes(m) ? m : "generic";
}

export async function acceptAction(f: FormData) {
  const { u, sid, back, q } = await guard(f);
  const rid = Number(s(f, "result_id"));
  const owner = await one<{ submission_id: number }>("SELECT submission_id FROM grading_results WHERE id=$1", [rid]);
  if (!owner || owner.submission_id !== sid) redirect(`${back}${q}error=invalid_input`);
  let err: string | null = null;
  try {
    await acceptResult(u.userId, rid, s(f, "reason") || null);
  } catch (e) {
    err = code(e);
  }
  revalidatePath(back);
  redirect(err ? `${back}${q}error=${err}` : `${back}${q}ok=accepted`);
}

/** Manual grade or override: always creates a new accepted revision with reviewer + reason. */
export async function overrideAction(f: FormData) {
  const { u, sid, back, q } = await guard(f);
  const score = Number(s(f, "score").replace(",", "."));
  if (!s(f, "score") || !Number.isFinite(score)) redirect(`${back}${q}error=score_required`);
  const steps = s(f, "steps")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 50)
    .map((l) => {
      const ok = l.startsWith("+");
      const bad = l.startsWith("-");
      return { description: ok || bad ? l.slice(1).trim() : l, correct: ok ? true : bad ? false : null };
    });
  const page = Number(s(f, "evidence_page"));
  const payload: GradingPayload = {
    extracted_answer: s(f, "extracted_answer") || null,
    steps,
    error_type: s(f, "error_type") || null,
    explanation: s(f, "explanation") || null,
    suggested_exercise: s(f, "suggested_exercise") || null,
    evidence_page: Number.isInteger(page) && page > 0 ? page : null,
    notes: ["parent_review"],
  };
  const hasAccepted = !!(await one("SELECT 1 FROM grading_results WHERE submission_id=$1 AND status='accepted'", [sid]));
  let err: string | null = null;
  try {
    await overrideResult(u.userId, sid, { score, payload, reason: s(f, "reason"), source: hasAccepted ? "override" : "manual" });
  } catch (e) {
    err = code(e);
  }
  revalidatePath(back);
  redirect(err ? `${back}${q}error=${err}` : `${back}${q}ok=accepted`);
}

/** AI-01 manual parent import of a structured result (e.g. from an approved external tool). */
export async function importAction(f: FormData) {
  const { u, sid, back, q } = await guard(f);
  const max = await one<{ max_score: number | null }>("SELECT r.max_score FROM submissions s LEFT JOIN rubrics r ON r.id=s.rubric_id WHERE s.id=$1", [sid]);
  // Accept a raw Gemini reply: strip ```json fences / surrounding prose before validating.
  const v = validateImport(extractJsonObject(s(f, "json")), max?.max_score ?? 10);
  if (!v.ok) redirect(`${back}${q}error=import_${v.error}`);
  if (v.value.score === null) redirect(`${back}${q}error=score_required`);
  let err: string | null = null;
  try {
    await overrideResult(u.userId, sid, { score: v.value.score, payload: v.value.payload, reason: s(f, "reason") || "import", source: "import" });
  } catch (e) {
    err = code(e);
  }
  redirect(err ? `${back}${q}error=${err}` : `${back}${q}ok=accepted`);
}

export async function clarifyAction(f: FormData) {
  const { u, sid, back, q } = await guard(f);
  const note = s(f, "note");
  if (!note) redirect(`${back}${q}error=required_fields`);
  await requestClarification(u.userId, sid, note);
  redirect(`${back}${q}ok=clarification_requested`);
}

export async function regradeAction(f: FormData) {
  const { u, sid, back, q } = await guard(f);
  await regrade(u.userId, sid);
  redirect(`${back}${q}ok=regrade_queued`);
}

export async function retryAction(f: FormData) {
  const { sid, back, q } = await guard(f);
  const jid = Number(s(f, "job_id"));
  const job = await one<{ submission_id: number }>("SELECT submission_id FROM grading_jobs WHERE id=$1", [jid]);
  if (!job || job.submission_id !== sid) redirect(`${back}${q}error=invalid_input`);
  const ok = await retryJob(jid);
  redirect(`${back}${q}${ok ? "ok=retry_queued" : "error=not_retryable"}`);
}

