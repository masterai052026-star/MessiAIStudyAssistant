import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { Flash } from "@/components/ui";
import { setAiLanguageAction } from "@/app/actions/account";
import { PasswordForm } from "@/components/PasswordForm";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const u = await requireUser("student");
  const { t } = await getT();
  const sp = await searchParams;
  return (
    <>
      <h1>{t("nav.profile")}</h1>
      <Flash t={t} sp={sp} />
      <div className="grid">
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{u.displayName}</h2>
          <p className="muted">
            {t("field.username")}: {u.username}
          </p>
          <form action={setAiLanguageAction} className="stack">
            <label>
              {t("profile.ai_language")}
              <span className="hint">{t("profile.ai_language_hint")}</span>
              <select name="ai_language" defaultValue={u.aiLanguage}>
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
                <option value="both">{t("profile.both")}</option>
              </select>
            </label>
            <button className="btn" type="submit">
              {t("common.save")}
            </button>
          </form>
        </section>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("profile.change_password")}</h2>
          <PasswordForm t={t} />
        </section>
      </div>
    </>
  );
}
