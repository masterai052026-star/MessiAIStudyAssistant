import { getT } from "@/i18n/server";
import { Flash } from "@/components/ui";
import { LocaleSwitch } from "@/components/Shell";
import { activateAction } from "@/app/actions/account";

export const dynamic = "force-dynamic";

/** Invite / password-reset link landing page (AUTH-01). */
export default async function ActivatePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const { t, locale } = await getT();
  const sp = await searchParams;
  return (
    <main className="auth">
      <div>
        <div className="auth-top">
          <LocaleSwitch t={t} locale={locale} />
        </div>
        <section className="card">
          <h1>{t("activate.title")}</h1>
          <Flash t={t} sp={sp} />
          <form action={activateAction} className="stack">
            <input type="hidden" name="token" value={token} />
            <label>
              {t("field.new_password")}
              <span className="hint">{t("hint.password")}</span>
              <input name="password" type="password" autoComplete="new-password" required minLength={8} />
            </label>
            <label>
              {t("field.password_confirm")}
              <input name="password2" type="password" autoComplete="new-password" required minLength={8} />
            </label>
            <button className="btn" type="submit">
              {t("activate.submit")}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
