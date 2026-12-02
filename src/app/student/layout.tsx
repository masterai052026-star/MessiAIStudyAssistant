import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { Shell } from "@/components/Shell";
import { startWorker } from "@/lib/grading";
import { getSetting } from "@/lib/db";
import { SETTING_ENABLED } from "@/lib/gemini";

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser("student");
  startWorker();
  const { t, locale } = await getT();
  // "Chấm bài" (Gemini self-check) only appears when the parent enabled it (ADR-0004, optional since ADR-0005).
  const geminiOn = (await getSetting(SETTING_ENABLED, "false")) === "true";
  return (
    <Shell t={t} locale={locale} role="student" displayName={u.displayName} hide={geminiOn ? [] : ["/student/grading"]}>
      {children}
    </Shell>
  );
}
