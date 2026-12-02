// ADM-01 data export: everything stored about one student as JSON (file contents referenced by page id).
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u || u.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const sid = Number((await ctx.params).id);
  if (!u.linkedStudentIds.includes(sid)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const student = await one(
    "SELECT s.id, s.grade_id, us.username, us.display_name, us.locale, us.ai_language, us.active, us.created_at FROM students s JOIN users us ON us.id=s.user_id WHERE s.id=$1",
    [sid],
  );
  const data = {
    exported_at: new Date().toISOString(),
    format: "smart-learning-ai/export/v1",
    student,
    assignments: await all("SELECT * FROM assignments WHERE student_id=$1 ORDER BY id", [sid]),
    goals: await all("SELECT * FROM goals WHERE student_id=$1 ORDER BY id", [sid]),
    submissions: await all("SELECT * FROM submissions WHERE student_id=$1 ORDER BY id", [sid]),
    submission_pages: await all(
      "SELECT p.id, p.submission_id, p.page_no, p.mime, p.size_bytes, p.created_at, p.deleted_at FROM submission_pages p JOIN submissions s ON s.id=p.submission_id WHERE s.student_id=$1 ORDER BY p.id",
      [sid],
    ),
    grading_results: await all("SELECT r.* FROM grading_results r JOIN submissions s ON s.id=r.submission_id WHERE s.student_id=$1 ORDER BY r.id", [sid]),
    mastery_evidence: await all("SELECT * FROM mastery_evidence WHERE student_id=$1 ORDER BY id", [sid]),
  };
  await audit(u.userId, "student.export", "student", sid);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="student-${sid}-export.json"`,
      "Cache-Control": "no-store",
    },
  });
}
