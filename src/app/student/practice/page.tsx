import { getT } from "@/i18n/server";
import { PlannedFeature } from "@/components/ui";

export default async function PracticePage() {
  const { t } = await getT();
  return <PlannedFeature t={t} title={t("nav.practice")} reqId="LRN-01" priority="P1" description={t("planned.practice")} />;
}
