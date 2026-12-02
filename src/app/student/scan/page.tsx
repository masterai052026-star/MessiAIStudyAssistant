import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { all, getSetting } from "@/lib/db";
import { gradeOfStudent, subjectsForGrade, activeTopicsForGrade } from "@/lib/queries";
import { ScanForm } from "@/components/ScanForm";
import { scanLabels } from "@/lib/scan-labels";

export default async function ScanPage({ searchParams }: { searchParams: Promise<{ assignment?: string }> }) {
  const u = await requireUser("student");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const gradeId = (await gradeOfStudent(u.studentId!))!;
  const subjects = await subjectsForGrade(gradeId);
  const topics = await activeTopicsForGrade(gradeId);
  const assignments = await all<{ id: number; title: string; subject_id: number; topic_id: number | null; question_text: string | null; due_date: string | null }>(
    "SELECT id, title, subject_id, topic_id, question_text, due_date FROM assignments WHERE student_id=$1 AND status='todo' ORDER BY due_date NULLS LAST, id",
    [u.studentId],
  );
  return (
    <>
      <h1>{t("nav.scan")}</h1>
      <p className="muted">{t("scan.intro")}</p>
      {(await getSetting("ai_mode", "manual")) === "api" && <p className="flash flash-ok">{t("scan.ai_disclosure")}</p>}
      <ScanForm
        L={scanLabels(t)}
        subjects={subjects.map((s) => ({ id: s.id, label: nameOf(s, locale) }))}
        topics={topics.map((x) => ({ id: x.id, subject_id: x.subject_id, label: nameOf(x, locale) }))}
        assignments={assignments.map((a) => ({ id: a.id, subject_id: a.subject_id, topic_id: a.topic_id, has_question: !!a.question_text, label: a.due_date ? `${a.title} (${a.due_date})` : a.title }))}
        maxPages={Number(await getSetting("max_pages", "10"))}
        maxMb={Number(await getSetting("max_upload_mb", "10"))}
        initialAssignment={Number(sp.assignment) || undefined}
      />
    </>
  );
}
