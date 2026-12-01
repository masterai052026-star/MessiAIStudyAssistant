import Link from "next/link";
import { getT } from "@/i18n/server";
import { PlannedFeature } from "@/components/ui";

export default async function ReportsPage() {
  const { t } = await getT();
  return (
    <>
      <PlannedFeature t={t} title={t("nav.reports")} reqId="REP-01" priority="P1" description={t("planned.reports")} />
      <p>
        <Link href="/admin">{t("planned.reports_now")}</Link>
      </p>
    </>
  );
}
