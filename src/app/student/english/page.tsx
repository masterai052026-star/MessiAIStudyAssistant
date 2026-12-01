import { getT } from "@/i18n/server";
import { PlannedFeature } from "@/components/ui";

export default async function EnglishPage() {
  const { t } = await getT();
  return <PlannedFeature t={t} title={t("nav.english")} reqId="ENG-01 / ENG-02" priority="P1" description={t("planned.english")} />;
}
