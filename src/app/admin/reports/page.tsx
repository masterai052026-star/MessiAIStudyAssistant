import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { linkedStudents, pickStudentId } from "@/lib/queries";
import { toPeriod } from "@/lib/learning";
import { Empty } from "@/components/ui";
import { StudentPicker } from "@/components/StudentPicker";
import { LearningReport } from "@/components/LearningReport";

/** REP-01 (subset): learning progress of a linked student, per subject, over each submission. */
export default async function LearningPage({ searchParams }: { searchParams: Promise<{ student?: string; days?: string }> }) {
  const u = await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const students = await linkedStudents(u);
  const sid = pickStudentId(u, sp.student);
  return (
    <>
      <div className="page-head">
        <h1>{t("nav.reports")}</h1>
        <p>{t("learn.intro_parent")}</p>
      </div>
      <StudentPicker t={t} students={students} selected={sid} action="/admin/reports" />
      {sid ? (
        <LearningReport t={t} locale={locale} studentId={sid} days={toPeriod(sp.days)} basePath={`/admin/reports?student=${sid}`} />
      ) : (
        <Empty>{t("admin.no_students")}</Empty>
      )}
    </>
  );
}
