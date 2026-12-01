import type { T } from "@/i18n/server";
import type { Locale } from "@/i18n/messages";
import { LocaleSwitch } from "./Shell";
import { BrandMark, Icon } from "./Icon";

/** Two-column auth layout: brand hero (≥960 px) + form card. */
export function AuthFrame({ t, locale, children }: { t: T; locale: Locale; children: React.ReactNode }) {
  return (
    <main className="auth">
      <section className="auth-hero" aria-hidden="true">
        <div className="brand">
          <BrandMark size={40} />
          <span>Smart Learning AI</span>
        </div>
        <h2>
          {t("auth.hero_lead")} <span>{t("auth.hero_accent")}</span>
        </h2>
        <p className="muted">{t("auth.hero_sub")}</p>
        <ul>
          {(["auth.hero_1", "auth.hero_2", "auth.hero_3"] as const).map((k) => (
            <li key={k}>
              <Icon name="check" />
              <span>{t(k)}</span>
            </li>
          ))}
        </ul>
      </section>
      <div className="auth-main">
        <div className="auth-panel">
          <div className="auth-top">
            <span className="brand">
              <BrandMark />
              <span>Smart Learning AI</span>
            </span>
            <LocaleSwitch t={t} locale={locale} />
          </div>
          <section className="card">{children}</section>
        </div>
      </div>
    </main>
  );
}
