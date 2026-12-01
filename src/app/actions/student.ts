"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, exec } from "@/lib/db";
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
