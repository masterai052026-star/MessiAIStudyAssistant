// GRD-02: lightweight job status for polling (no result content for students until accepted).
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { canAccessStudent } from "@/lib/rbac";
import { one } from "@/lib/db";
import { kickWorker } from "@/lib/grading";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const id = Number((await ctx.params).id);
  const s = await one<{ student_id: number; status: string; updated_at: Date }>("SELECT student_id, status, updated_at FROM submissions WHERE id=$1", [id]);
  if (!s || !canAccessStudent(u, s.student_id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const job = await one<{ status: string; attempts: number; error: string | null }>(
    "SELECT status, attempts, error FROM grading_jobs WHERE submission_id=$1 ORDER BY id DESC LIMIT 1",
    [id],
  );
  if (job?.status === "queued") kickWorker();
  return NextResponse.json(
    { status: s.status, job: job ? { status: job.status, attempts: job.attempts, error: u.role === "admin" ? job.error : undefined } : null, updated_at: s.updated_at },
    { headers: { "Cache-Control": "no-store" } },
  );
}
