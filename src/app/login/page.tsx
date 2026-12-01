import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { Flash } from "@/components/ui";
import { LocaleSwitch } from "@/components/Shell";
import { loginAction } from "@/app/actions/account";
import { currentUser, hasAnyAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  if (!(await hasAnyAdmin())) redirect("/setup");
  const u = await currentUser();
  if (u) redirect(u.role === "admin" ? "/admin" : "/student");
  const { t, locale } = await getT();
  const sp = await searchParams;
  return (
    <main className="auth">
      <div>
        <div className="auth-top">
          <LocaleSwitch t={t} locale={locale} />
        </div>
        <section className="card">
          <h1>{t("login.title")}</h1>
          <p className="muted">{t("login.subtitle")}</p>
          <Flash t={t} sp={sp} />
          <form action={loginAction} className="stack">
            <label>
              {t("field.username")}
              <input name="username" autoComplete="username" required autoFocus />
            </label>
            <label>
              {t("field.password")}
              <input name="password" type="password" autoComplete="current-password" required />
            </label>
            <button className="btn" type="submit">
              {t("login.submit")}
            </button>
          </form>
          <p className="muted">{t("login.forgot_hint")}</p>
        </section>
      </div>
    </main>
  );
}
