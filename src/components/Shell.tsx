import Link from "next/link";
import type { T } from "@/i18n/server";
import type { MsgKey } from "@/i18n/messages";
import type { Locale } from "@/i18n/messages";
import { logoutAction, setLocaleAction } from "@/app/actions/account";
import { NavLinks, BackField } from "./NavLinks";
import { BrandMark, Icon } from "./Icon";

/** Icon name for a nav href: last path segment, root pages use "dashboard". */
function iconFor(href: string): string {
  const seg = href.split("/").filter(Boolean);
  if (seg.length === 1) return "dashboard";
  return seg[1] === "ai-usage" ? "ai" : seg[1];
}

export const STUDENT_NAV: { href: string; key: MsgKey }[] = [
  { href: "/student", key: "nav.dashboard" },
  { href: "/student/schedule", key: "nav.schedule" },
  { href: "/student/scan", key: "nav.scan" },
  { href: "/student/grading", key: "nav.grading" },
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
  { href: "/admin/media", key: "nav.media" },
  { href: "/admin/settings", key: "nav.settings" },
  { href: "/admin/audit", key: "nav.audit" },
];

export function LocaleSwitch({ t, locale }: { t: T; locale: Locale }) {
  return (
    <form action={setLocaleAction} className="locale-switch">
      <BackField />
      <input type="hidden" name="locale" value={locale === "vi" ? "en" : "vi"} />
      <button type="submit" className="btn btn-ghost" aria-label={t("common.switch_language")} lang={locale === "vi" ? "en" : "vi"}>
        <Icon name="globe" size={16} />
        <span className="btn-label">{locale === "vi" ? "English" : "Tiếng Việt"}</span>
      </button>
    </form>
  );
}

export function Shell({ t, locale, role, displayName, children, hide = [] }: { t: T; locale: Locale; role: "admin" | "student"; displayName: string; children: React.ReactNode; hide?: string[] }) {
  const nav = (role === "admin" ? ADMIN_NAV : STUDENT_NAV).filter((n) => !hide.includes(n.href)).map((n) => ({ href: n.href, label: t(n.key), icon: iconFor(n.href) }));
  const initials = displayName.trim().split(/\s+/).map((w) => w[0]).slice(-2).join("").toUpperCase();
  return (
    <div className="shell">
      <a className="skip" href="#main">
        {t("common.skip_to_content")}
      </a>
      <header className="topbar">
        <Link href={role === "admin" ? "/admin" : "/student"} className="brand">
          <BrandMark />
          <span>
            Smart Learning AI
            <span className="brand-sub">{role === "admin" ? t("role.admin") : t("role.student")}</span>
          </span>
        </Link>
        <div className="topbar-right">
          <span className="who">
            <span className="avatar" aria-hidden="true">
              {initials}
            </span>
            <span className="who-name">{displayName}</span>
          </span>
          <LocaleSwitch t={t} locale={locale} />
          <form action={logoutAction}>
            <button className="btn btn-ghost" type="submit">
              <Icon name="logout" size={16} />
              <span className="btn-label">{t("common.logout")}</span>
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
