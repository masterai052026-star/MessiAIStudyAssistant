import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { Flash } from "@/components/ui";
import { LocaleSwitch } from "@/components/Shell";
import { setupAdminAction } from "@/app/actions/account";
import { hasAnyAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** First run only: create the parent/admin account. Disabled once an admin exists. */
export default async function SetupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await hasAnyAdmin()) redirect("/login");
  const { t, locale } = await getT();
  const sp = await searchParams;
  return (
    <main className="auth">
      <div>
        <div className="auth-top">
          <LocaleSwitch t={t} locale={locale} />
        </div>
        <section className="card">
          <h1>{t("setup.title")}</h1>
          <p className="muted">{t("setup.subtitle")}</p>
          <Flash t={t} sp={sp} />
          <form action={setupAdminAction} className="stack">
            <label>
              {t("field.display_name")}
              <input name="display_name" required maxLength={100} />
            </label>
            <label>
              {t("field.username")}
              <span className="hint">{t("hint.username")}</span>
              <input name="username" autoComplete="username" required pattern="[a-zA-Z0-9._\-]{3,40}" />
            </label>
            <label>
              {t("field.password")}
              <span className="hint">{t("hint.password")}</span>
              <input name="password" type="password" autoComplete="new-password" required minLength={8} />
            </label>
            <label>
              {t("field.password_confirm")}
              <input name="password2" type="password" autoComplete="new-password" required minLength={8} />
            </label>
            <button className="btn" type="submit">
              {t("setup.submit")}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
