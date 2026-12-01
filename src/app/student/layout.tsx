import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { Shell } from "@/components/Shell";
import { startWorker } from "@/lib/grading";

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser("student");
  startWorker();
  const { t, locale } = await getT();
  return (
    <Shell t={t} locale={locale} role="student" displayName={u.displayName}>
      {children}
    </Shell>
  );
}
