import { cookies } from "next/headers";
import { messages, type Locale, type MsgKey } from "./messages";
import { currentUser } from "@/lib/auth";

export const LOCALE_COOKIE = "slai_locale";

export async function getLocale(): Promise<Locale> {
  const u = await currentUser().catch(() => null);
  if (u) return u.locale;
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  return c === "en" ? "en" : "vi"; // Vietnamese is the default (PRD UX)
}

export type T = (key: MsgKey, vars?: Record<string, string | number>) => string;

export function translator(locale: Locale): T {
  return (key, vars) => {
    let s: string = messages[locale][key] ?? messages.vi[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
}

export async function getT(): Promise<{ t: T; locale: Locale }> {
  const locale = await getLocale();
  return { t: translator(locale), locale };
}

/** Pick the localised name column. */
export function nameOf(row: { name_vi: string; name_en: string }, locale: Locale): string {
  return locale === "en" ? row.name_en : row.name_vi;
}
