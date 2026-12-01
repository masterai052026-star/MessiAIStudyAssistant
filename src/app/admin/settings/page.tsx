import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { getSetting } from "@/lib/db";
import { Flash } from "@/components/ui";
import { PasswordForm } from "@/components/PasswordForm";
import { setAiModeAction, setUploadLimitsAction } from "@/app/actions/admin";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const u = await requireUser("admin");
  const { t } = await getT();
  const sp = await searchParams;
  const mode = await getSetting("ai_mode", "manual");
  return (
    <>
      <h1>{t("nav.settings")}</h1>
      <Flash t={t} sp={sp} />
      <div className="grid">
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("settings.ai_mode")}</h2>
          <p className="muted">{t("settings.ai_mode_hint")}</p>
          <form action={setAiModeAction} className="stack">
            <fieldset>
              <legend>{t("settings.grading_mode")}</legend>
              {(["manual", "mock", "local", "api"] as const).map((m) => (
                <label key={m} className="check">
                  <input type="radio" name="ai_mode" value={m} defaultChecked={mode === m} /> {t(`aimode.${m}`)} — <span className="muted">{t(`aimode_desc.${m}`)}</span>
                </label>
              ))}
            </fieldset>
            <button className="btn" type="submit">
              {t("common.save")}
            </button>
          </form>
        </section>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("settings.uploads")}</h2>
          <form action={setUploadLimitsAction} className="stack">
            <label>
              {t("settings.max_upload_mb")}
              <input name="max_upload_mb" type="number" min={1} max={25} defaultValue={await getSetting("max_upload_mb", "10")} />
            </label>
            <label>
              {t("settings.max_pages")}
              <input name="max_pages" type="number" min={1} max={30} defaultValue={await getSetting("max_pages", "10")} />
            </label>
            <button className="btn" type="submit">
              {t("common.save")}
            </button>
          </form>
        </section>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("profile.change_password")}</h2>
          <p className="muted">
            {u.displayName} ({u.username})
          </p>
          <PasswordForm t={t} />
        </section>
      </div>
    </>
  );
}
