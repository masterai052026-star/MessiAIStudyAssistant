import Link from "next/link";
import type { T } from "@/i18n/server";
import type { MsgKey } from "@/i18n/messages";
import type { Locale } from "@/i18n/messages";
import { logoutAction, setLocaleAction } from "@/app/actions/account";
import { NavLinks, BackField } from "./NavLinks";

export const STUDENT_NAV: { href: string; key: MsgKey }[] = [
  { href: "/student", key: "nav.dashboard" },
  { href: "/student/schedule", key: "nav.schedule" },
  { href: "/student/scan", key: "nav.scan" },
  { href: "/student/subjects", key: "nav.subjects" },
  { href: "/student/english", key: "nav.english" },
  { href: "/student/tutor", key: "nav.tutor" },
  { href: "/student/practice", key: "nav.practice" },
  { href: "/student/mistakes", key: "nav.mistakes" },
  { href: "/student/progress", key: "nav.progress" },
  { href: "/student/profile", key: "nav.profile" },
];

export const ADMIN_NAV: { href: string; key: MsgKey }[] = [
  { href: "/admin", key: "nav.dashboard" },
  { href: "/admin/students", key: "nav.students" },
  { href: "/admin/curriculum", key: "nav.curriculum" },
  { href: "/admin/assignments", key: "nav.assignments" },
  { href: "/admin/review", key: "nav.review" },
  { href: "/admin/plans", key: "nav.plans" },
  { href: "/admin/reports", key: "nav.reports" },
  { href: "/admin/ai-usage", key: "nav.ai_usage" },
  { href: "/admin/settings", key: "nav.settings" },
  { href: "/admin/audit", key: "nav.audit" },
];

export function LocaleSwitch({ t, locale }: { t: T; locale: Locale }) {
  return (
    <form action={setLocaleAction} className="locale-switch">
      <BackField />
      <input type="hidden" name="locale" value={locale === "vi" ? "en" : "vi"} />
      <button type="submit" className="btn btn-ghost" aria-label={t("common.switch_language")} lang={locale === "vi" ? "en" : "vi"}>
        {locale === "vi" ? "English" : "Tiếng Việt"}
      </button>
    </form>
  );
}

export function Shell({ t, locale, role, displayName, children }: { t: T; locale: Locale; role: "admin" | "student"; displayName: string; children: React.ReactNode }) {
  const nav = (role === "admin" ? ADMIN_NAV : STUDENT_NAV).map((n) => ({ href: n.href, label: t(n.key) }));
  return (
    <div className="shell">
      <a className="skip" href="#main">
        {t("common.skip_to_content")}
      </a>
      <header className="topbar">
        <Link href={role === "admin" ? "/admin" : "/student"} className="brand">
          <span aria-hidden="true">✦</span> Smart Learning AI
        </Link>
        <div className="topbar-right">
          <span className="who">
            {displayName} · {role === "admin" ? t("role.admin") : t("role.student")}
          </span>
          <LocaleSwitch t={t} locale={locale} />
          <form action={logoutAction}>
            <button className="btn btn-ghost" type="submit">
              {t("common.logout")}
            </button>
          </form>
        </div>
      </header>
      <div className="layout">
        <nav className="sidebar" aria-label={t("common.main_navigation")}>
          <NavLinks items={nav} />
        </nav>
        <main id="main" className="content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
