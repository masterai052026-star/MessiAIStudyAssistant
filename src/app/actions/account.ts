"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { one, exec, tx } from "@/lib/db";
import { hashPassword, verifyPassword, passwordPolicyError, sha256 } from "@/lib/crypto";
import {
  createSession, destroySession, currentUser, requireUser, hasAnyAdmin,
  loginBlocked, recordLoginFailure, clearLoginFailures,
} from "@/lib/auth";
import { audit } from "@/lib/audit";
import { LOCALE_COOKIE } from "@/i18n/server";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const USERNAME_RE = /^[a-zA-Z0-9._-]{3,40}$/;

/** Only allow same-site relative redirects. */
function safeBack(v: string, fallback: string) {
  return v.startsWith("/") && !v.startsWith("//") ? v : fallback;
}

export async function loginAction(form: FormData) {
  const username = str(form, "username");
  const password = String(form.get("password") ?? "");
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const key = `${username.toLowerCase()}|${ip}`;
  if (loginBlocked(key)) redirect("/login?error=too_many_attempts");
  const u = await one<{ id: number; password_hash: string | null; active: boolean; role: string }>(
    "SELECT id, password_hash, active, role FROM users WHERE lower(username) = lower($1)",
    [username],
  );
  if (!u || !u.active || !verifyPassword(password, u.password_hash)) {
    recordLoginFailure(key);
    await audit(u?.id ?? null, "auth.login_failed", "user", u?.id);
    redirect("/login?error=invalid_credentials");
  }
  clearLoginFailures(key);
  await createSession(u.id);
  await audit(u.id, "auth.login", "user", u.id);
  redirect(u.role === "admin" ? "/admin" : "/student");
}

export async function logoutAction() {
  const u = await currentUser();
  await destroySession();
  if (u) await audit(u.userId, "auth.logout", "user", u.userId);
  redirect("/login");
}

/** First-run only: create the parent/admin account when no admin exists. */
export async function setupAdminAction(form: FormData) {
  if (await hasAnyAdmin()) redirect("/login");
  const username = str(form, "username");
  const displayName = str(form, "display_name");
  const pw = String(form.get("password") ?? "");
  if (!USERNAME_RE.test(username)) redirect("/setup?error=invalid_username");
  if (!displayName) redirect("/setup?error=required_fields");
  const pe = passwordPolicyError(pw);
  if (pe) redirect(`/setup?error=${pe}`);
  if (pw !== String(form.get("password2") ?? "")) redirect("/setup?error=password_mismatch");
  const id = await tx(async (c) => {
    // Re-check inside the transaction (serialised by advisory lock) to avoid two first admins.
    await c.query("SELECT pg_advisory_xact_lock(727002)");
    if ((await c.query("SELECT 1 FROM users WHERE role='admin'")).rowCount) return null;
    const r = await c.query("INSERT INTO users (username, display_name, password_hash, role) VALUES ($1,$2,$3,'admin') RETURNING id", [username, displayName, hashPassword(pw)]);
    return r.rows[0].id as number;
  });
  if (!id) redirect("/login");
  await audit(id, "auth.setup_admin", "user", id);
  await createSession(id);
  redirect("/admin");
}

/** Invite or reset link: set a new password. Token is single use. */
export async function activateAction(form: FormData) {
  const token = str(form, "token");
  const pw = String(form.get("password") ?? "");
  const back = `/activate/${encodeURIComponent(token)}`;
  const pe = passwordPolicyError(pw);
  if (pe) redirect(`${back}?error=${pe}`);
  if (pw !== String(form.get("password2") ?? "")) redirect(`${back}?error=password_mismatch`);
  const userId = await tx(async (c) => {
    const r = await c.query(
      "UPDATE auth_tokens SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id",
      [sha256(token)],
    );
    if (!r.rowCount) return null;
    const uid = r.rows[0].user_id as number;
    await c.query("UPDATE users SET password_hash = $2 WHERE id = $1", [uid, hashPassword(pw)]);
    await c.query("DELETE FROM auth_sessions WHERE user_id = $1", [uid]);
    return uid;
  });
  if (!userId) redirect(`${back}?error=token_invalid`);
  await audit(userId, "auth.password_set_via_token", "user", userId);
  redirect("/login?ok=password_set");
}

export async function changePasswordAction(form: FormData) {
  const u = await requireUser();
  const back = u.role === "admin" ? "/admin/settings" : "/student/profile";
  const row = await one<{ password_hash: string }>("SELECT password_hash FROM users WHERE id=$1", [u.userId]);
  if (!verifyPassword(String(form.get("current") ?? ""), row?.password_hash ?? null)) redirect(`${back}?error=invalid_credentials`);
  const pw = String(form.get("password") ?? "");
  const pe = passwordPolicyError(pw);
  if (pe) redirect(`${back}?error=${pe}`);
  if (pw !== String(form.get("password2") ?? "")) redirect(`${back}?error=password_mismatch`);
  await exec("UPDATE users SET password_hash=$2 WHERE id=$1", [u.userId, hashPassword(pw)]);
  await audit(u.userId, "auth.password_changed", "user", u.userId);
  redirect(`${back}?ok=saved`);
}

/** I18N-01: switch UI language; persisted on the user record and in a cookie. */
export async function setLocaleAction(form: FormData) {
  const locale = str(form, "locale") === "en" ? "en" : "vi";
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", sameSite: "lax", maxAge: 365 * 86400 });
  const u = await currentUser();
  if (u) await exec("UPDATE users SET locale=$2 WHERE id=$1", [u.userId, locale]);
  redirect(safeBack(str(form, "back"), "/"));
}

/** I18N-01: AI response language, independent of UI language. */
export async function setAiLanguageAction(form: FormData) {
  const u = await requireUser();
  const v = str(form, "ai_language");
  if (!["vi", "en", "both"].includes(v)) redirect("/student/profile?error=invalid_input");
  await exec("UPDATE users SET ai_language=$2 WHERE id=$1", [u.userId, v]);
  redirect(`${u.role === "admin" ? "/admin/settings" : "/student/profile"}?ok=saved`);
}
