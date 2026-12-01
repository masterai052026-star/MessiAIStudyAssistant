import Link from "next/link";
import type { T } from "@/i18n/server";
import type { MsgKey } from "@/i18n/messages";
import { messages } from "@/i18n/messages";

/** Success/error banner from ?ok=code / ?error=code. Unknown codes fall back to a generic message. */
export function Flash({ t, sp }: { t: T; sp: { ok?: string; error?: string } }) {
  const known = (k: string): k is MsgKey => k in messages.vi;
  if (sp.error) {
    const key = `err.${sp.error}`;
    return (
      <div className="flash flash-error" role="alert">
        {known(key) ? t(key) : t("err.generic")}
      </div>
    );
  }
  if (sp.ok) {
    const key = `ok.${sp.ok}`;
    return (
      <div className="flash flash-ok" role="status">
        {known(key) ? t(key) : t("ok.saved")}
      </div>
    );
  }
  return null;
}

/** Honest placeholder for P1/P2 scope that is retained but not built in this release. */
export function PlannedFeature({ t, title, reqId, priority, description }: { t: T; title: string; reqId: string; priority: "P1" | "P2"; description: string }) {
  return (
    <section className="card planned">
      <h1>{title}</h1>
      <p className="badge badge-muted">
        {reqId} · {priority} — {t("planned.badge")}
      </p>
      <p>{description}</p>
      <p className="muted">{t("planned.note")}</p>
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function StatusBadge({ t, status }: { t: T; status: string }) {
  const key = `status.${status}`;
  const label = key in messages.vi ? t(key as MsgKey) : status;
  return <span className={`badge badge-${status}`}>{label}</span>;
}

export function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link className="back" href={href}>
      ← {children}
    </Link>
  );
}

export function fmtDate(d: Date | string | null | undefined, locale: string): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d.length === 10 ? `${d}T00:00:00` : d) : d;
  return date.toLocaleDateString(locale === "en" ? "en-GB" : "vi-VN", { year: "numeric", month: "2-digit", day: "2-digit" });
}

export function fmtDateTime(d: Date | string | null | undefined, locale: string): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleString(locale === "en" ? "en-GB" : "vi-VN", { dateStyle: "short", timeStyle: "short" });
}

export function fmtScore(score: number | null, max: number | null): string {
  if (score === null || max === null) return "—";
  return `${Number(score).toLocaleString("vi-VN")} / ${Number(max).toLocaleString("vi-VN")}`;
}
