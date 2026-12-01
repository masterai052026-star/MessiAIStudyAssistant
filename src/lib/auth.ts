import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { one, all, exec, type Queryable, pool } from "./db";
import { newToken, sha256 } from "./crypto";
import type { Actor, Role } from "./rbac";
import { canAccessStudent } from "./rbac";

export const SESSION_COOKIE = "slai_session";
const SESSION_DAYS = 14;

export interface CurrentUser extends Actor {
  username: string;
  displayName: string;
  locale: "vi" | "en";
  aiLanguage: "vi" | "en" | "both";
}

async function secureCookies(): Promise<boolean> {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  const h = await headers();
  return (h.get("x-forwarded-proto") ?? "").startsWith("https") || process.env.NODE_ENV === "production";
}

export async function createSession(userId: number) {
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await exec("INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)", [sha256(token), userId, expires]);
  await exec("DELETE FROM auth_sessions WHERE expires_at < now()");
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: await secureCookies(), path: "/", expires });
}

export async function destroySession() {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (token) await exec("DELETE FROM auth_sessions WHERE token_hash = $1", [sha256(token)]);
  c.delete(SESSION_COOKIE);
}

export async function loadActor(userId: number, q: Queryable = pool()): Promise<CurrentUser | null> {
  const u = await one<{ id: number; username: string; display_name: string; role: Role; locale: "vi" | "en"; ai_language: "vi" | "en" | "both"; active: boolean; student_id: number | null }>(
    `SELECT u.id, u.username, u.display_name, u.role, u.locale, u.ai_language, u.active, s.id AS student_id
     FROM users u LEFT JOIN students s ON s.user_id = u.id WHERE u.id = $1`,
    [userId],
    q,
  );
  if (!u || !u.active) return null;
  const linked = u.role === "admin" ? (await all<{ student_id: number }>("SELECT student_id FROM parent_students WHERE parent_user_id = $1", [u.id], q)).map((r) => r.student_id) : [];
  return {
    userId: u.id,
    role: u.role,
    username: u.username,
    displayName: u.display_name,
    locale: u.locale,
    aiLanguage: u.ai_language,
    studentId: u.student_id,
    linkedStudentIds: linked,
  };
}

export async function currentUser(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const s = await one<{ user_id: number }>("SELECT user_id FROM auth_sessions WHERE token_hash = $1 AND expires_at > now()", [sha256(token)]);
  return s ? loadActor(s.user_id) : null;
}

export async function requireUser(role?: Role): Promise<CurrentUser> {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (role && u.role !== role) redirect(u.role === "admin" ? "/admin" : "/student");
  return u;
}

export class ForbiddenError extends Error {
  constructor() {
    super("forbidden");
  }
}

/** Throws (never redirects) — for route handlers and server actions acting on a student. */
export function assertStudentAccess(u: CurrentUser, studentId: number) {
  if (!canAccessStudent(u, studentId)) throw new ForbiddenError();
}

export async function hasAnyAdmin(): Promise<boolean> {
  return !!(await one("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1"));
}

// --- in-memory login throttle (per process): 5 failures / 15 minutes per key
const g = globalThis as unknown as { __slaiThrottle?: Map<string, number[]> };
const throttle = (g.__slaiThrottle ??= new Map<string, number[]>());
export function loginBlocked(key: string): boolean {
  const now = Date.now();
  const hits = (throttle.get(key) ?? []).filter((t) => now - t < 15 * 60_000);
  throttle.set(key, hits);
  return hits.length >= 5;
}
export function recordLoginFailure(key: string) {
  throttle.set(key, [...(throttle.get(key) ?? []), Date.now()]);
}
export function clearLoginFailures(key: string) {
  throttle.delete(key);
}

/** Invite/reset link token. Previous unused tokens for the user are invalidated. */
export async function issueToken(userId: number, kind: "invite" | "reset", q: Queryable = pool()): Promise<string> {
  const token = newToken();
  const hours = kind === "invite" ? 72 : 24;
  await exec("UPDATE auth_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL", [userId], q);
  await exec("INSERT INTO auth_tokens (token_hash, user_id, kind, expires_at) VALUES ($1, $2, $3, now() + make_interval(hours => $4))", [sha256(token), userId, kind, hours], q);
  return token;
}
