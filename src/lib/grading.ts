// GRD-01..03 grading workflow:
// capture -> validate -> queue -> extract -> rubric/deterministic checks -> parent review -> accepted -> mastery evidence.
// Only ACCEPTED results count (dashboards, mastery). Pending/superseded results never count.
import type pg from "pg";
import { one, all, exec, tx, getSetting, type Queryable } from "./db";
import { draftFromAvailableData, scoreWithinBounds, type GradingPayload } from "./grading-core";
import { providerForMode, providerBlockReason, reserve, settle, release, type AiMode } from "./ai";
import { audit } from "./audit";

const MAX_ATTEMPTS = 3;
const JOB_TIMEOUT_SEC = 120;
export const DEFAULT_MAX_SCORE = 10;

export interface SubmissionRow {
  id: number;
  student_id: number;
  assignment_id: number | null;
  subject_id: number;
  topic_id: number | null;
  rubric_id: number | null;
  question_text: string | null;
  answer_key: string | null;
  student_answer_text: string | null;
  status: string;
  clarification_note: string | null;
  created_at: Date;
}

export interface ResultRow {
  id: number;
  submission_id: number;
  revision: number;
  source: string;
  status: string;
  score: number | null;
  max_score: number | null;
  provisional: boolean;
  confidence: string | null;
  payload: GradingPayload;
  reviewer_id: number | null;
  reviewer_name?: string | null;
  reason: string | null;
  supersedes_id: number | null;
  created_at: Date;
  reviewed_at: Date | null;
}

async function maxScoreFor(q: Queryable, sub: { rubric_id: number | null }): Promise<number> {
  if (!sub.rubric_id) return DEFAULT_MAX_SCORE;
  const r = await one<{ max_score: number }>("SELECT max_score FROM rubrics WHERE id = $1", [sub.rubric_id], q);
  return r?.max_score ?? DEFAULT_MAX_SCORE;
}

/** Queue a grading job. Idempotent per key: re-enqueueing the same key returns the existing job. */
export async function enqueue(q: Queryable, submissionId: number, key: string): Promise<number> {
  const mode = (await getSetting("ai_mode", "manual")) as AiMode;
  const row = await one<{ id: number }>(
    `INSERT INTO grading_jobs (submission_id, idempotency_key, status, mode) VALUES ($1, $2, 'queued', $3)
     ON CONFLICT (idempotency_key) DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key RETURNING id`,
    [submissionId, key, mode],
    q,
  );
  await exec("UPDATE submissions SET status='queued', updated_at=now() WHERE id=$1 AND status <> 'accepted'", [submissionId], q);
  return row!.id;
}

/** Retry a failed job with the same idempotency key (does not create a duplicate job). */
export async function retryJob(jobId: number): Promise<boolean> {
  const n = await exec("UPDATE grading_jobs SET status='queued', error=NULL, updated_at=now() WHERE id=$1 AND status='failed'", [jobId]);
  if (n) await exec("UPDATE submissions SET status='queued', updated_at=now() WHERE id=(SELECT submission_id FROM grading_jobs WHERE id=$1) AND status <> 'accepted'", [jobId]);
  kickWorker();
  return n > 0;
}

async function nextRevision(q: Queryable, submissionId: number): Promise<number> {
  const r = await one<{ n: number }>("SELECT COALESCE(MAX(revision),0)+1 AS n FROM grading_results WHERE submission_id=$1", [submissionId], q);
  return r!.n;
}

/** Claim and process one queued job. Returns false when the queue is empty. */
export async function processOne(): Promise<boolean> {
  // Recover jobs stuck in 'running' (crash/timeout): bounded retries.
  await exec(
    `UPDATE grading_jobs SET status = CASE WHEN attempts >= $1 THEN 'failed' ELSE 'queued' END,
       error = CASE WHEN attempts >= $1 THEN 'timeout' ELSE error END, updated_at = now()
     WHERE status='running' AND updated_at < now() - make_interval(secs => $2)`,
    [MAX_ATTEMPTS, JOB_TIMEOUT_SEC],
  );
  const job = await one<{ id: number; submission_id: number; mode: AiMode; attempts: number }>(
    `UPDATE grading_jobs SET status='running', attempts=attempts+1, updated_at=now()
     WHERE id = (SELECT id FROM grading_jobs WHERE status='queued' ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1)
     RETURNING id, submission_id, mode, attempts`,
  );
  if (!job) return false;
  try {
    await tx((c) => runJob(c, job));
  } catch (e) {
    const msg = e instanceof Error ? e.message.slice(0, 300) : "error";
    await exec("UPDATE grading_jobs SET status=$2, error=$3, updated_at=now() WHERE id=$1", [job.id, job.attempts >= MAX_ATTEMPTS ? "failed" : "queued", msg]);
    if (job.attempts >= MAX_ATTEMPTS) await exec("UPDATE submissions SET status='failed', updated_at=now() WHERE id=$1 AND status<>'accepted'", [job.submission_id]);
  }
  return true;
}

async function runJob(c: pg.PoolClient, job: { id: number; submission_id: number; mode: AiMode }) {
  const sub = await one<SubmissionRow>("SELECT * FROM submissions WHERE id=$1 FOR UPDATE", [job.submission_id], c);
  if (!sub) {
    await exec("UPDATE grading_jobs SET status='failed', error='submission_missing', updated_at=now() WHERE id=$1", [job.id], c);
    return;
  }
  const provider = await providerForMode(job.mode, c);
  const blocked = providerBlockReason(provider);
  if (blocked) {
    await exec("UPDATE grading_jobs SET status='failed', error=$2, updated_at=now() WHERE id=$1", [job.id, blocked], c);
    await exec("UPDATE submissions SET status='failed', updated_at=now() WHERE id=$1 AND status<>'accepted'", [sub.id], c);
    await audit(null, "grading.blocked", "submission", sub.id, { reason: blocked, mode: job.mode }, c);
    return;
  }
  const maxScore = await maxScoreFor(c, sub);

  if (job.mode === "manual") {
    // No automated grading: the parent grades in Review.
    await exec("UPDATE submissions SET status='awaiting_review', updated_at=now() WHERE id=$1 AND status<>'accepted'", [sub.id], c);
    await exec("UPDATE grading_jobs SET status='done', updated_at=now() WHERE id=$1", [job.id], c);
    return;
  }

  // mock: reserve (free provider -> zero cost), produce a clearly-labelled draft from data we really have.
  const r = await reserve(c, provider!, job.id, 0, 0, false);
  if (!r.ok) {
    await exec("UPDATE grading_jobs SET status='failed', error=$2, updated_at=now() WHERE id=$1", [job.id, r.reason], c);
    await exec("UPDATE submissions SET status='failed', updated_at=now() WHERE id=$1 AND status<>'accepted'", [sub.id], c);
    return;
  }
  try {
    const draft = draftFromAvailableData({ studentAnswerText: sub.student_answer_text, answerKey: sub.answer_key, maxScore, mode: "mock" });
    if (!scoreWithinBounds(draft.score, draft.maxScore)) throw new Error("score_out_of_bounds");
    await exec(
      `INSERT INTO grading_results (submission_id, revision, source, status, score, max_score, provisional, confidence, payload)
       VALUES ($1,$2,'mock','pending_review',$3,$4,$5,$6,$7)`,
      [sub.id, await nextRevision(c, sub.id), draft.score, draft.maxScore, draft.provisional, draft.confidence, JSON.stringify(draft.payload)],
      c,
    );
    // Mock makes no external call: tokens/cost are genuinely zero.
    await settle(c, r.usageId, 0, 0, 0);
  } catch (e) {
    await release(c, r.usageId);
    throw e;
  }
  // Automatic scores stay pending until benchmarked against parent-reviewed fixtures (BRD success measures).
  await exec("UPDATE submissions SET status='awaiting_review', updated_at=now() WHERE id=$1 AND status<>'accepted'", [sub.id], c);
  await exec("UPDATE grading_jobs SET status='done', updated_at=now() WHERE id=$1", [job.id], c);
}

// ---------------------------------------------------------------- review (GRD-03)

/** Rebuild mastery evidence for one submission from its accepted result only. */
async function refreshMastery(c: Queryable, submissionId: number) {
  await exec("DELETE FROM mastery_evidence WHERE submission_id=$1", [submissionId], c);
  await exec(
    `INSERT INTO mastery_evidence (student_id, topic_id, submission_id, result_id, score_pct)
     SELECT s.student_id, s.topic_id, s.id, r.id, ROUND(r.score / r.max_score * 100, 2)
     FROM submissions s JOIN grading_results r ON r.submission_id = s.id AND r.status = 'accepted'
     WHERE s.id = $1 AND s.topic_id IS NOT NULL AND r.score IS NOT NULL AND r.max_score > 0`,
    [submissionId],
    c,
  );
}

async function supersedeAccepted(c: Queryable, submissionId: number): Promise<number | null> {
  const prev = await one<{ id: number }>("UPDATE grading_results SET status='superseded' WHERE submission_id=$1 AND status='accepted' RETURNING id", [submissionId], c);
  return prev?.id ?? null;
}

/** Accept a pending result as-is. A null score cannot be accepted (no invented scores). */
export async function acceptResult(reviewerId: number, resultId: number, reason: string | null) {
  await tx(async (c) => {
    const r = await one<ResultRow>("SELECT * FROM grading_results WHERE id=$1 FOR UPDATE", [resultId], c);
    if (!r || r.status !== "pending_review") throw new Error("result_not_pending");
    if (r.score === null) throw new Error("score_required");
    const prev = await supersedeAccepted(c, r.submission_id);
    await exec("UPDATE grading_results SET status='accepted', reviewer_id=$2, reason=$3, reviewed_at=now(), supersedes_id=COALESCE(supersedes_id,$4) WHERE id=$1", [resultId, reviewerId, reason, prev], c);
    await exec("UPDATE submissions SET status='accepted', updated_at=now() WHERE id=$1", [r.submission_id], c);
    await refreshMastery(c, r.submission_id);
    await audit(reviewerId, "grading.accept", "grading_result", resultId, { submission: r.submission_id, superseded: prev }, c);
  });
}

/** Parent override or manual grade: new accepted revision; earlier revisions are preserved. */
export async function overrideResult(reviewerId: number, submissionId: number, input: { score: number; payload: GradingPayload; reason: string; source: "manual" | "override" | "import" }) {
  await tx(async (c) => {
    const sub = await one<SubmissionRow>("SELECT * FROM submissions WHERE id=$1 FOR UPDATE", [submissionId], c);
    if (!sub) throw new Error("not_found");
    const maxScore = await maxScoreFor(c, sub);
    if (!scoreWithinBounds(input.score, maxScore)) throw new Error("score_out_of_bounds");
    if (!input.reason.trim()) throw new Error("reason_required");
    await exec("UPDATE grading_results SET status='superseded' WHERE submission_id=$1 AND status='pending_review'", [submissionId], c);
    const prev = await supersedeAccepted(c, submissionId);
    const row = await one<{ id: number }>(
      `INSERT INTO grading_results (submission_id, revision, source, status, score, max_score, provisional, confidence, payload, reviewer_id, reason, supersedes_id, reviewed_at)
       VALUES ($1,$2,$3,'accepted',$4,$5,false,'high',$6,$7,$8,$9,now()) RETURNING id`,
      [submissionId, await nextRevision(c, submissionId), input.source, input.score, maxScore, JSON.stringify(input.payload), reviewerId, input.reason.trim(), prev],
      c,
    );
    await exec("UPDATE submissions SET status='accepted', updated_at=now() WHERE id=$1", [submissionId], c);
    await refreshMastery(c, submissionId);
    await audit(reviewerId, `grading.${input.source}`, "submission", submissionId, { result: row!.id, superseded: prev, score: input.score }, c);
  });
}

/** Reject a pending result and ask the student for clarification. */
export async function requestClarification(reviewerId: number, submissionId: number, note: string) {
  await tx(async (c) => {
    await exec("UPDATE grading_results SET status='rejected', reviewer_id=$2, reason=$3, reviewed_at=now() WHERE submission_id=$1 AND status='pending_review'", [submissionId, reviewerId, note], c);
    await exec("UPDATE submissions SET status='needs_clarification', clarification_note=$2, updated_at=now() WHERE id=$1 AND status<>'accepted'", [submissionId, note], c);
    await audit(reviewerId, "grading.clarify", "submission", submissionId, {}, c);
  });
}

/** Regrade: a new job with a new key. Current accepted result stays valid until a new one is accepted. */
export async function regrade(reviewerId: number, submissionId: number) {
  await tx(async (c) => {
    const n = await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM grading_jobs WHERE submission_id=$1", [submissionId], c);
    await enqueue(c, submissionId, `sub:${submissionId}:regrade:${(n?.n ?? 0) + 1}`);
    await audit(reviewerId, "grading.regrade", "submission", submissionId, {}, c);
  });
  kickWorker();
}

export async function resultsFor(submissionId: number): Promise<ResultRow[]> {
  return all<ResultRow>(
    "SELECT r.*, u.display_name AS reviewer_name FROM grading_results r LEFT JOIN users u ON u.id = r.reviewer_id WHERE submission_id=$1 ORDER BY revision DESC",
    [submissionId],
  );
}

// ---------------------------------------------------------------- in-process worker
const g = globalThis as unknown as { __slaiWorker?: { running: boolean; timer?: NodeJS.Timeout } };

export function kickWorker() {
  const w = (g.__slaiWorker ??= { running: false });
  if (w.running) return;
  w.running = true;
  setImmediate(async () => {
    try {
      for (let i = 0; i < 50 && (await processOne()); i++);
    } catch (e) {
      console.error("[grading-worker]", e instanceof Error ? e.message : e);
    } finally {
      w.running = false;
    }
  });
}

export function startWorker() {
  const w = (g.__slaiWorker ??= { running: false });
  if (w.timer) return;
  w.timer = setInterval(kickWorker, 5_000);
  w.timer.unref?.();
  kickWorker();
}
