import { getT } from "@/i18n/server";
import { PlannedFeature } from "@/components/ui";

export default async function MistakesPage() {
  const { t } = await getT();
  return <PlannedFeature t={t} title={t("nav.mistakes")} reqId="LRN-01" priority="P1" description={t("planned.mistakes")} />;
}
