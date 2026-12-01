import { getT } from "@/i18n/server";
import { PlannedFeature } from "@/components/ui";

export default async function TutorPage() {
  const { t } = await getT();
  return <PlannedFeature t={t} title={t("nav.tutor")} reqId="TUT-01" priority="P1" description={t("planned.tutor")} />;
}
