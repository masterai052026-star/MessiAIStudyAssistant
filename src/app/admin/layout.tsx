import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { Shell } from "@/components/Shell";
import { startWorker } from "@/lib/grading";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser("admin");
  startWorker();
  const { t, locale } = await getT();
  return (
    <Shell t={t} locale={locale} role="admin" displayName={u.displayName}>
      {children}
    </Shell>
  );
}
