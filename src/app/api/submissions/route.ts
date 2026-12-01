// SUB-01 / GRD-01: create a submission with 1..N pages, then queue async grading.
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { canAccessStudent } from "@/lib/rbac";
import { one, exec, tx, getSetting } from "@/lib/db";
import { checkFile } from "@/lib/files";
import { saveFile, deleteFile } from "@/lib/storage";
import { needsClarification } from "@/lib/grading-core";
import { enqueue, kickWorker } from "@/lib/grading";
import { audit } from "@/lib/audit";
import { sameOrigin } from "@/lib/http";

export const runtime = "nodejs";

const err = (code: string, status = 400) => NextResponse.json({ error: code }, { status });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return err("bad_origin", 403);
  const u = await currentUser();
  if (!u) return err("unauthenticated", 401);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return err("invalid_form");
  }
  const str = (k: string) => String(form.get(k) ?? "").trim();
  const studentId = u.role === "student" ? u.studentId : Number(str("student_id"));
  if (!studentId || !canAccessStudent(u, studentId)) return err("forbidden", 403);

  const assignmentId = Number(str("assignment_id")) || null;
  let subjectId = Number(str("subject_id")) || null;
  let topicId = Number(str("topic_id")) || null;
  let rubricId: number | null = null;
  let question = str("question_text") || null;
  let answerKey = u.role === "admin" ? str("answer_key") || null : null; // students never supply the key
  const studentAnswer = str("student_answer_text").slice(0, 2000) || null;

  if (assignmentId) {
    const a = await one<{ subject_id: number; topic_id: number | null; rubric_id: number | null; question_text: string | null; answer_key: string | null }>(
      "SELECT subject_id, topic_id, rubric_id, question_text, answer_key FROM assignments WHERE id=$1 AND student_id=$2",
      [assignmentId, studentId],
    );
    if (!a) return err("assignment_not_found", 404);
    subjectId = a.subject_id;
    topicId = a.topic_id;
    rubricId = a.rubric_id;
    question = question ?? a.question_text;
    answerKey = a.answer_key ?? answerKey;
  }
  if (!subjectId) return err("subject_required");
  const subjOk = await one("SELECT 1 FROM subjects sj JOIN students st ON st.grade_id=sj.grade_id WHERE sj.id=$1 AND st.id=$2", [subjectId, studentId]);
  if (!subjOk) return err("subject_invalid");
  if (topicId && !(await one("SELECT 1 FROM topics t JOIN curriculum_versions cv ON cv.id=t.curriculum_version_id WHERE t.id=$1 AND cv.subject_id=$2", [topicId, subjectId]))) {
    return err("topic_invalid");
  }

  const files = form.getAll("pages").filter((x): x is File => typeof x === "object" && x !== null && "arrayBuffer" in x);
  const maxPages = Number(await getSetting("max_pages", "10"));
  const maxBytes = Number(await getSetting("max_upload_mb", "10")) * 1024 * 1024;
  if (files.length === 0) return err("no_pages");
  if (files.length > maxPages) return err("too_many_pages");

  // Validate all files by content before storing anything.
  const checked: { buf: Uint8Array; mime: "image/jpeg" | "image/png" | "application/pdf" }[] = [];
  for (const f of files) {
    if (f.size > maxBytes) return err("too_large");
    const buf = new Uint8Array(await f.arrayBuffer());
    const c = checkFile(buf, maxBytes);
    if (!c.ok) return err(c.error);
    checked.push({ buf, mime: c.mime });
  }

  const keys: string[] = [];
  try {
    for (const c of checked) keys.push(saveFile(c.buf, c.mime));
    const clarify = needsClarification(question);
    const subId = await tx(async (cl) => {
      const s = await one<{ id: number }>(
        `INSERT INTO submissions (student_id, assignment_id, subject_id, topic_id, rubric_id, question_text, answer_key, student_answer_text, status, clarification_note, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [studentId, assignmentId, subjectId, topicId, rubricId, question, answerKey, studentAnswer, clarify ? "needs_clarification" : "queued", clarify ? "missing_question" : null, u.userId],
        cl,
      );
      for (let i = 0; i < checked.length; i++) {
        await exec("INSERT INTO submission_pages (submission_id, page_no, storage_key, mime, size_bytes) VALUES ($1,$2,$3,$4,$5)", [s!.id, i + 1, keys[i], checked[i].mime, checked[i].buf.length], cl);
      }
      if (!clarify) await enqueue(cl, s!.id, `sub:${s!.id}:initial`);
      await audit(u.userId, "submission.create", "submission", s!.id, { pages: checked.length, clarify }, cl);
      return s!.id;
    });
    kickWorker();
    return NextResponse.json({ id: subId, status: needsClarification(question) ? "needs_clarification" : "queued" }, { status: 201 });
  } catch (e) {
    for (const k of keys) deleteFile(k);
    console.error("[submissions]", e instanceof Error ? e.message : e);
    return err("server_error", 500);
  }
}
