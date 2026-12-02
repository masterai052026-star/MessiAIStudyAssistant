"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, all, exec, tx, setSetting } from "@/lib/db";
import { requireUser, issueToken, assertStudentAccess, type CurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { deleteFile } from "@/lib/storage";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const n = (f: FormData, k: string): number | null => {
  const v = s(f, k);
  if (v === "") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : NaN;
};
const id = (f: FormData, k: string): number | null => {
  const x = n(f, k);
  return x !== null && Number.isInteger(x) && x > 0 ? x : null;
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const USERNAME_RE = /^[a-zA-Z0-9._-]{3,40}$/;
import { LINK_COOKIE } from "@/lib/http";
import { findModel } from "@/lib/llm-catalog";
import { parseIds, safeMediaBack, BUSY_STATUSES } from "@/lib/media";
import { checkKey } from "@/lib/llm-grader";
import { apiReadiness, type Provider } from "@/lib/ai";
import { VISIBILITY_SETTING, toVisibility } from "@/lib/result-visibility";
import { isValidEmail, smtpConfigured, sendMail } from "@/lib/notify";
import { SETTING_ENABLED, SETTING_SKILL, SETTING_TRIGGER, skillSettingFor, isValidSkillName, toTrigger } from "@/lib/gemini";

async function admin(): Promise<CurrentUser> {
  return requireUser("admin");
}

function fail(path: string, code: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${code}`);
}
function done(path: string, code = "saved"): never {
  revalidatePath(path.split("?")[0]);
  redirect(`${path}${path.includes("?") ? "&" : "?"}ok=${code}`);
}

/** Show a one-time invite/reset link via a short-lived httpOnly cookie (not in the URL/history). */
async function flashLink(kind: "invite" | "reset", token: string, name: string) {
  (await cookies()).set(LINK_COOKIE, JSON.stringify({ kind, token, name }), { httpOnly: true, sameSite: "strict", path: "/admin/students", maxAge: 300 });
}

// ---------------------------------------------------------------- students (AUTH-01, ADM-01)

export async function createStudentAction(f: FormData) {
  const u = await admin();
  const P = "/admin/students";
  const username = s(f, "username");
  const displayName = s(f, "display_name");
  const gradeId = id(f, "grade_id");
  if (!USERNAME_RE.test(username)) fail(P, "invalid_username");
  if (!displayName || !gradeId) fail(P, "required_fields");
  if (await one("SELECT 1 FROM users WHERE lower(username)=lower($1)", [username])) fail(P, "username_taken");
  const { token, studentId } = await tx(async (c) => {
    const user = await one<{ id: number }>("INSERT INTO users (username, display_name, role, locale) VALUES ($1,$2,'student','vi') RETURNING id", [username, displayName], c);
    const st = await one<{ id: number }>("INSERT INTO students (user_id, grade_id) VALUES ($1,$2) RETURNING id", [user!.id, gradeId], c);
    await exec("INSERT INTO parent_students (parent_user_id, student_id) VALUES ($1,$2)", [u.userId, st!.id], c);
    const token = await issueToken(user!.id, "invite", c);
    await audit(u.userId, "student.create", "student", st!.id, { username }, c);
    return { token, studentId: st!.id };
  });
  await flashLink("invite", token, displayName);
  done(`${P}?student=${studentId}`, "student_created");
}

export async function resetLinkAction(f: FormData) {
  const u = await admin();
  const sid = id(f, "student_id");
  if (!sid) fail("/admin/students", "invalid_input");
  assertStudentAccess(u, sid);
  const st = await one<{ user_id: number; display_name: string }>("SELECT s.user_id, us.display_name FROM students s JOIN users us ON us.id=s.user_id WHERE s.id=$1", [sid]);
  if (!st) fail("/admin/students", "not_found");
  const token = await issueToken(st.user_id, "reset");
  await audit(u.userId, "student.reset_link", "student", sid);
  await flashLink("reset", token, st.display_name);
  done("/admin/students", "link_created");
}

export async function toggleStudentActiveAction(f: FormData) {
  const u = await admin();
  const sid = id(f, "student_id");
  if (!sid) fail("/admin/students", "invalid_input");
  assertStudentAccess(u, sid);
  await tx(async (c) => {
    const r = await one<{ user_id: number; active: boolean }>(
      "UPDATE users SET active = NOT active WHERE id = (SELECT user_id FROM students WHERE id=$1) RETURNING id AS user_id, active",
      [sid],
      c,
    );
    if (r && !r.active) await exec("DELETE FROM auth_sessions WHERE user_id=$1", [r.user_id], c);
    await audit(u.userId, r?.active ? "student.activate" : "student.deactivate", "student", sid, {}, c);
  });
  done("/admin/students");
}

/** ADM-01 deletion: removes stored files and all derived records (cascade). Requires typing the username. */
export async function deleteStudentAction(f: FormData) {
  const u = await admin();
  const sid = id(f, "student_id");
  if (!sid) fail("/admin/students", "invalid_input");
  assertStudentAccess(u, sid);
  const st = await one<{ user_id: number; username: string }>("SELECT s.user_id, us.username FROM students s JOIN users us ON us.id=s.user_id WHERE s.id=$1", [sid]);
  if (!st) fail("/admin/students", "not_found");
  if (s(f, "confirm") !== st.username) fail("/admin/students", "confirm_mismatch");
  const keys = (await all<{ storage_key: string }>("SELECT p.storage_key FROM submission_pages p JOIN submissions sb ON sb.id=p.submission_id WHERE sb.student_id=$1 AND p.storage_key IS NOT NULL", [sid])).map((r) => r.storage_key);
  await tx(async (c) => {
    await exec("DELETE FROM users WHERE id=$1", [st.user_id], c); // cascades: student, submissions, pages, results, evidence, tasks, goals
    await audit(u.userId, "student.delete", "student", sid, { username: st.username, files: keys.length }, c);
  });
  let failed = 0;
  for (const k of keys) {
    try {
      deleteFile(k);
    } catch {
      failed++;
    }
  }
  if (failed) await audit(u.userId, "student.delete_files_failed", "student", sid, { failed });
  done("/admin/students", "student_deleted");
}

// ---------------------------------------------------------------- curriculum (CUR-01)

const CUR = "/admin/curriculum";

export async function addGradeAction(f: FormData) {
  const u = await admin();
  const code = s(f, "code").toUpperCase();
  if (!/^[A-Z0-9_-]{1,20}$/.test(code) || !s(f, "name_vi") || !s(f, "name_en")) fail(CUR, "required_fields");
  if (await one("SELECT 1 FROM grades WHERE code=$1", [code])) fail(CUR, "duplicate");
  const r = await one<{ id: number }>("INSERT INTO grades (code, name_vi, name_en, sort) VALUES ($1,$2,$3,$4) RETURNING id", [code, s(f, "name_vi"), s(f, "name_en"), n(f, "sort") ?? 0]);
  await audit(u.userId, "curriculum.grade_add", "grade", r!.id);
  done(`${CUR}?grade=${r!.id}`);
}

export async function addSubjectAction(f: FormData) {
  const u = await admin();
  const gradeId = id(f, "grade_id");
  const code = s(f, "code").toUpperCase();
  if (!gradeId || !/^[A-Z0-9_-]{1,20}$/.test(code) || !s(f, "name_vi") || !s(f, "name_en")) fail(CUR, "required_fields");
  if (await one("SELECT 1 FROM subjects WHERE grade_id=$1 AND code=$2", [gradeId, code])) fail(`${CUR}?grade=${gradeId}`, "duplicate");
  const r = await one<{ id: number }>("INSERT INTO subjects (grade_id, code, name_vi, name_en) VALUES ($1,$2,$3,$4) RETURNING id", [gradeId, code, s(f, "name_vi"), s(f, "name_en")]);
  await audit(u.userId, "curriculum.subject_add", "subject", r!.id);
  done(`${CUR}?grade=${gradeId}&subject=${r!.id}`);
}

export async function addVersionAction(f: FormData) {
  const u = await admin();
  const subjectId = id(f, "subject_id");
  if (!subjectId || !s(f, "name")) fail(CUR, "required_fields");
  const r = await one<{ id: number }>("INSERT INTO curriculum_versions (subject_id, name) VALUES ($1,$2) RETURNING id", [subjectId, s(f, "name")]);
  await audit(u.userId, "curriculum.version_add", "curriculum_version", r!.id);
  done(`${s(f, "back") || CUR}`);
}

export async function setVersionStatusAction(f: FormData) {
  const u = await admin();
  const vid = id(f, "version_id");
  const status = s(f, "status");
  const back = s(f, "back") || CUR;
  if (!vid || !["draft", "active", "retired"].includes(status)) fail(back, "invalid_input");
  await tx(async (c) => {
    if (status === "active") {
      await exec("UPDATE curriculum_versions SET status='retired' WHERE status='active' AND subject_id=(SELECT subject_id FROM curriculum_versions WHERE id=$1) AND id<>$1", [vid], c);
    }
    await exec("UPDATE curriculum_versions SET status=$2 WHERE id=$1", [vid, status], c);
    await audit(u.userId, "curriculum.version_status", "curriculum_version", vid, { status }, c);
  });
  done(back);
}

export async function addTopicAction(f: FormData) {
  const u = await admin();
  const vid = id(f, "version_id");
  const parent = id(f, "parent_id");
  const back = s(f, "back") || CUR;
  if (!vid || !s(f, "name_vi") || !s(f, "name_en")) fail(back, "required_fields");
  if (parent && !(await one("SELECT 1 FROM topics WHERE id=$1 AND curriculum_version_id=$2", [parent, vid]))) fail(back, "invalid_input");
  const r = await one<{ id: number }>("INSERT INTO topics (curriculum_version_id, parent_id, name_vi, name_en, sort) VALUES ($1,$2,$3,$4,$5) RETURNING id", [vid, parent, s(f, "name_vi"), s(f, "name_en"), n(f, "sort") ?? 0]);
  await audit(u.userId, "curriculum.topic_add", "topic", r!.id);
  done(back);
}

export async function deleteTopicAction(f: FormData) {
  const u = await admin();
  const tid = id(f, "topic_id");
  const back = s(f, "back") || CUR;
  if (!tid) fail(back, "invalid_input");
  if (await one("SELECT 1 FROM mastery_evidence WHERE topic_id=$1 LIMIT 1", [tid])) fail(back, "topic_has_evidence");
  await exec("DELETE FROM topics WHERE id=$1", [tid]);
  await audit(u.userId, "curriculum.topic_delete", "topic", tid);
  done(back);
}

export async function addResourceAction(f: FormData) {
  const u = await admin();
  const tid = id(f, "topic_id");
  const back = s(f, "back") || CUR;
  const url = s(f, "url");
  if (!tid || !s(f, "title")) fail(back, "required_fields");
  if (url && !/^https?:\/\/\S+$/.test(url)) fail(back, "invalid_url");
  await exec("INSERT INTO resources (topic_id, title, url, note) VALUES ($1,$2,$3,$4)", [tid, s(f, "title"), url || null, s(f, "note") || null]);
  await audit(u.userId, "curriculum.resource_add", "topic", tid);
  done(back);
}

/** Rubric criteria: one per line "criterion | points". max_score = sum of points. */
export async function addRubricAction(f: FormData) {
  const u = await admin();
  const subjectId = id(f, "subject_id");
  const back = s(f, "back") || CUR;
  if (!subjectId || !s(f, "name")) fail(back, "required_fields");
  const criteria: { name: string; points: number }[] = [];
  for (const line of s(f, "criteria").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [name, pts] = line.split("|").map((x) => x.trim());
    const p = Number(pts);
    if (!name || !Number.isFinite(p) || p <= 0 || p > 1000) fail(back, "invalid_rubric");
    criteria.push({ name, points: p });
  }
  if (!criteria.length || criteria.length > 30) fail(back, "invalid_rubric");
  const max = criteria.reduce((a, c) => a + c.points, 0);
  await exec("INSERT INTO rubrics (subject_id, name, criteria, max_score) VALUES ($1,$2,$3,$4)", [subjectId, s(f, "name"), JSON.stringify(criteria), max]);
  await audit(u.userId, "curriculum.rubric_add", "subject", subjectId);
  done(back);
}

// ---------------------------------------------------------------- assignments & plans (PLAN-01)

export async function createAssignmentAction(f: FormData) {
  const u = await admin();
  const sid = id(f, "student_id");
  const P = `/admin/assignments?student=${sid ?? ""}`;
  const subjectId = id(f, "subject_id");
  const due = s(f, "due_date");
  if (!sid || !subjectId || !s(f, "title")) fail(P, "required_fields");
  assertStudentAccess(u, sid);
  if (due && !DATE_RE.test(due)) fail(P, "invalid_date");
  // subject/topic/rubric must belong to the student's grade
  const ok = await one(
    `SELECT 1 FROM students st JOIN subjects sj ON sj.grade_id = st.grade_id AND sj.id = $2 WHERE st.id = $1`,
    [sid, subjectId],
  );
  if (!ok) fail(P, "invalid_input");
  const topicId = id(f, "topic_id");
  if (topicId && !(await one("SELECT 1 FROM topics t JOIN curriculum_versions cv ON cv.id=t.curriculum_version_id WHERE t.id=$1 AND cv.subject_id=$2", [topicId, subjectId]))) fail(P, "invalid_input");
  const rubricId = id(f, "rubric_id");
  if (rubricId && !(await one("SELECT 1 FROM rubrics WHERE id=$1 AND subject_id=$2", [rubricId, subjectId]))) fail(P, "invalid_input");
  const r = await one<{ id: number }>(
    `INSERT INTO assignments (student_id, subject_id, topic_id, rubric_id, title, instructions, question_text, answer_key, due_date, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [sid, subjectId, topicId, rubricId, s(f, "title"), s(f, "instructions") || null, s(f, "question_text") || null, s(f, "answer_key") || null, due || null, u.userId],
  );
  await audit(u.userId, "assignment.create", "assignment", r!.id, { student: sid });
  done(P, "assignment_created");
}

export async function updateAssignmentAction(f: FormData) {
  const u = await admin();
  const aid = id(f, "assignment_id");
  const back = s(f, "back") || "/admin/plans";
  if (!aid) fail(back, "invalid_input");
  const a = await one<{ student_id: number }>("SELECT student_id FROM assignments WHERE id=$1", [aid]);
  if (!a) fail(back, "not_found");
  assertStudentAccess(u, a.student_id);
  const due = s(f, "due_date");
  if (due && !DATE_RE.test(due)) fail(back, "invalid_date");
  const status = s(f, "status");
  if (status && !["todo", "done"].includes(status)) fail(back, "invalid_input");
  await exec(
    `UPDATE assignments SET due_date=$2, title=COALESCE(NULLIF($3,''), title),
       status=COALESCE(NULLIF($4,''), status),
       completed_at = CASE WHEN NULLIF($4,'')='todo' THEN NULL WHEN NULLIF($4,'')='done' AND completed_at IS NULL THEN now() ELSE completed_at END
     WHERE id=$1`,
    [aid, due || null, s(f, "title"), status],
  );
  await audit(u.userId, "assignment.update", "assignment", aid, { due: due || null, status: status || undefined });
  done(back);
}

export async function deleteAssignmentAction(f: FormData) {
  const u = await admin();
  const aid = id(f, "assignment_id");
  const back = s(f, "back") || "/admin/assignments";
  if (!aid) fail(back, "invalid_input");
  const a = await one<{ student_id: number }>("SELECT student_id FROM assignments WHERE id=$1", [aid]);
  if (!a) fail(back, "not_found");
  assertStudentAccess(u, a.student_id);
  await exec("DELETE FROM assignments WHERE id=$1", [aid]);
  await audit(u.userId, "assignment.delete", "assignment", aid);
  done(back);
}

export async function addGoalAction(f: FormData) {
  const u = await admin();
  const sid = id(f, "student_id");
  const P = `/admin/plans?student=${sid ?? ""}`;
  const period = s(f, "period");
  const target = id(f, "target_count") ?? 1;
  if (!sid || !["daily", "weekly"].includes(period) || !s(f, "description")) fail(P, "required_fields");
  assertStudentAccess(u, sid);
  await exec("INSERT INTO goals (student_id, period, description, target_count) VALUES ($1,$2,$3,$4)", [sid, period, s(f, "description"), Math.min(target, 100)]);
  await audit(u.userId, "goal.create", "student", sid);
  done(P);
}

export async function toggleGoalAction(f: FormData) {
  const u = await admin();
  const gid = id(f, "goal_id");
  const back = s(f, "back") || "/admin/plans";
  if (!gid) fail(back, "invalid_input");
  const g = await one<{ student_id: number }>("SELECT student_id FROM goals WHERE id=$1", [gid]);
  if (!g) fail(back, "not_found");
  assertStudentAccess(u, g.student_id);
  await exec("UPDATE goals SET active = NOT active WHERE id=$1", [gid]);
  await audit(u.userId, "goal.toggle", "goal", gid);
  done(back);
}

// ---------------------------------------------------------------- AI & settings (AI-01, AI-02, ADM-01)

const SET = "/admin/settings";

export async function setAiModeAction(f: FormData) {
  const u = await admin();
  const mode = s(f, "ai_mode");
  if (!["manual", "mock", "local", "api"].includes(mode)) fail(SET, "invalid_input");
  if (mode === "local") fail(SET, "local_not_available");
  if (mode === "api") {
    const r = await apiReadiness();
    if (!r.keySet) fail(SET, "key_api_key_missing");
    if (!r.enabled || !r.approved) fail(SET, "provider_not_approved");
    if (!r.budget) fail(SET, "paid_needs_budget");
  }
  await setSetting("ai_mode", mode);
  await audit(u.userId, "settings.ai_mode", "settings", "ai_mode", { mode });
  done(SET);
}

export async function setUploadLimitsAction(f: FormData) {
  const u = await admin();
  const mb = id(f, "max_upload_mb");
  const pages = id(f, "max_pages");
  if (!mb || mb > 25 || !pages || pages > 30) fail(SET, "invalid_input");
  await setSetting("max_upload_mb", String(mb));
  await setSetting("max_pages", String(pages));
  await audit(u.userId, "settings.upload_limits", "settings", "upload", { mb, pages });
  done(SET);
}

export async function addProviderAction(f: FormData) {
  const u = await admin();
  const mode = s(f, "mode");
  const name = s(f, "name");
  const model = s(f, "model");
  const env = s(f, "secret_env_var");
  if (!["local", "api"].includes(mode) || !name || !model) fail("/admin/ai-usage", "required_fields");
  if (env && !/^[A-Z][A-Z0-9_]{1,63}$/.test(env)) fail("/admin/ai-usage", "invalid_env_var");
  if (await one("SELECT 1 FROM ai_providers WHERE name=$1", [name])) fail("/admin/ai-usage", "duplicate");
  // New providers start disabled and NOT approved for child data; paid flag is informational until approved.
  await exec("INSERT INTO ai_providers (name, mode, model, paid, enabled, child_data_approved, secret_env_var) VALUES ($1,$2,$3,$4,false,false,$5)", [name, mode, model, f.get("paid") === "on", env || null]);
  await audit(u.userId, "ai.provider_add", "ai_provider", name, { mode, model, paid: f.get("paid") === "on" });
  done("/admin/ai-usage");
}

export async function updateProviderAction(f: FormData) {
  const u = await admin();
  const pid = id(f, "provider_id");
  const P = "/admin/ai-usage";
  if (!pid) fail(P, "invalid_input");
  const p = await one<{ mode: string; api_type: string; paid: boolean; child_data_approved: boolean; enabled: boolean; model: string }>(
    "SELECT mode, api_type, paid, child_data_approved, enabled, model FROM ai_providers WHERE id=$1",
    [pid],
  );
  if (!p) fail(P, "not_found");
  const num = (k: string, min: number, max: number, int = false) => {
    const v = n(f, k);
    if (v === null) return null;
    if (!Number.isFinite(v) || v < min || v > max || (int && !Number.isInteger(v))) fail(P, "invalid_input");
    return v;
  };
  const tokenLimit = num("monthly_token_limit", 0, 1e9, true) ?? 0;
  const costLimit = num("monthly_cost_limit", 0, 1000) ?? 0;
  const enabled = f.get("enabled") === "on";
  const approved = f.get("child_data_approved") === "on";
  // Approving child data or enabling a paid provider needs an explicit confirmation tick (BRD constraints).
  if ((approved && !p.child_data_approved) || (enabled && p.paid && !p.enabled)) {
    if (f.get("confirm") !== "on") fail(P, "confirm_required");
  }
  if (enabled && p.paid && costLimit <= 0) fail(P, "paid_needs_budget");
  if ((p.mode === "manual" || p.mode === "mock") && !approved) fail(P, "invalid_input");

  // API providers: model from the catalog (prices follow the model) + operational limits.
  let model = p.model, inP: number | null = null, outP: number | null = null;
  if (p.api_type === "anthropic") {
    const m = findModel(s(f, "model"));
    if (!m) fail(P, "invalid_model");
    model = m.id;
    inP = m.inputPerMTok;
    outP = m.outputPerMTok;
  }
  const daily = num("daily_cost_limit", 0, 1000) ?? 0;
  const perStudent = num("per_student_daily_calls", 0, 500, true) ?? 20;
  const maxPages = num("max_pages_per_call", 1, 20, true) ?? 6;
  const maxOut = num("max_output_tokens", 1000, 64000, true) ?? 8000;
  const effort = ["low", "medium", "high"].includes(s(f, "effort")) ? s(f, "effort") : "medium";

  await exec(
    `UPDATE ai_providers SET monthly_token_limit=$2, monthly_cost_limit=$3, enabled=$4, child_data_approved=$5,
       model=$6, input_price_per_mtok=COALESCE($7, input_price_per_mtok), output_price_per_mtok=COALESCE($8, output_price_per_mtok),
       daily_cost_limit=$9, per_student_daily_calls=$10, max_pages_per_call=$11, max_output_tokens=$12, effort=$13
     WHERE id=$1`,
    [pid, tokenLimit, costLimit, enabled, approved, model, inP, outP, daily, perStudent, maxPages, maxOut, effort],
  );
  await audit(u.userId, "ai.provider_update", "ai_provider", pid, { model, tokenLimit, costLimit, daily, perStudent, maxPages, maxOut, effort, enabled, approved });
  done(P);
}

/** Free key check (model metadata lookup, no tokens billed). Never reveals the key. */
export async function checkProviderKeyAction(f: FormData) {
  const u = await admin();
  const P = "/admin/ai-usage";
  const pid = id(f, "provider_id");
  if (!pid) fail(P, "invalid_input");
  const p = await one<Provider>("SELECT * FROM ai_providers WHERE id=$1", [pid]);
  if (!p || p.api_type !== "anthropic") fail(P, "not_found");
  const r = await checkKey(p);
  await audit(u.userId, "ai.key_check", "ai_provider", pid, { ok: r.ok, error: r.ok ? undefined : r.error });
  if (!r.ok) fail(P, `key_${r.error}`);
  done(P, "key_ok");
}

// ---------------------------------------------------------------- Parent e-mail notification

export async function setNotifyAction(f: FormData) {
  const u = await admin();
  const P = "/admin/settings";
  const email = s(f, "parent_email");
  const on = f.get("notify_on_submit") === "on";
  if (email && !isValidEmail(email)) fail(P, "invalid_email");
  if (on && !email) fail(P, "invalid_email");
  await setSetting("parent_email", email);
  await setSetting("notify_on_submit", on ? "true" : "false");
  await audit(u.userId, "settings.notify", "settings", "parent_email", { on });
  done(P);
}

export async function sendTestEmailAction() {
  const u = await admin();
  const P = "/admin/settings";
  const to = (await one<{ value: string }>("SELECT value FROM settings WHERE key='parent_email'"))?.value ?? "";
  if (!isValidEmail(to)) fail(P, "invalid_email");
  if (!smtpConfigured()) fail(P, "smtp_not_configured");
  let ok = true;
  try {
    await sendMail(to, "[Smart Learning AI] Email thử", "Email thử từ Smart Learning AI. Nếu bạn nhận được thư này, thông báo bài nộp đã hoạt động.");
  } catch {
    ok = false;
  }
  await audit(u.userId, ok ? "notify.test_sent" : "notify.test_failed", "settings", "parent_email");
  if (!ok) fail(P, "email_send_failed");
  done(P, "email_sent");
}

// ---------------------------------------------------------------- Student self-check with Gemini skill (ADR-0004)

/**
 * Parent turns student self-check on/off and names the Gemini skill (default + per subject).
 * Turning it on requires the confirmation tick (child-facing AI, BC-02 / D-08).
 */
export async function setStudentGeminiAction(f: FormData) {
  const u = await admin();
  const enable = f.get("enabled") === "on";
  const wasEnabled = (await one<{ value: string }>("SELECT value FROM settings WHERE key=$1", [SETTING_ENABLED]))?.value === "true";
  if (enable && !wasEnabled && f.get("confirm") !== "on") fail("/admin/settings", "confirm_required");
  const trigger = toTrigger(s(f, "trigger"));
  const entries: [string, string][] = [[SETTING_SKILL, s(f, "skill_default")]];
  for (const sub of await all<{ code: string }>("SELECT DISTINCT code FROM subjects ORDER BY code")) {
    entries.push([skillSettingFor(sub.code), s(f, `skill_${sub.code}`)]);
  }
  for (const [, name] of entries) if (name && !isValidSkillName(name)) fail("/admin/settings", "invalid_skill_name");
  await tx(async (c) => {
    await setSetting(SETTING_ENABLED, enable ? "true" : "false", c);
    await setSetting(SETTING_TRIGGER, trigger, c);
    for (const [key, name] of entries) {
      if (name) await setSetting(key, name.trim(), c);
      else await exec("DELETE FROM settings WHERE key=$1", [key], c);
    }
    await audit(u.userId, "settings.student_gemini", "settings", SETTING_ENABLED, { enabled: enable, trigger, skills: entries.filter(([, v]) => v).map(([k]) => k) }, c);
  });
  revalidatePath("/admin/settings");
  redirect("/admin/settings?ok=saved#gemini");
}

/** How AI results reach the student (A show_pending / B auto_accept / C parent_first). B needs a confirmation tick. */
export async function setResultVisibilityAction(f: FormData) {
  const u = await admin();
  const v = toVisibility(s(f, "visibility"));
  const prev = (await one<{ value: string }>("SELECT value FROM settings WHERE key=$1", [VISIBILITY_SETTING]))?.value;
  if (v === "auto_accept" && prev !== "auto_accept" && f.get("confirm_auto") !== "on") fail("/admin/settings", "confirm_required");
  await setSetting(VISIBILITY_SETTING, v);
  await audit(u.userId, "settings.ai_result_visibility", "settings", VISIBILITY_SETTING, { from: prev ?? "parent_first", to: v });
  redirect("/admin/settings?ok=saved#visibility");
}

// ---------------------------------------------------------------- media management (ADM-02)

/**
 * Delete uploaded page FILES to free disk space. The submission, scores, feedback and learning evidence stay;
 * the page row is kept and marked deleted. Pages of submissions being graded right now are skipped.
 */
export async function deleteMediaAction(f: FormData) {
  const u = await admin();
  const back = safeMediaBack(s(f, "back"));
  const only = s(f, "only");
  const ids = parseIds(only ? [only] : f.getAll("ids"));
  if (ids.length === 0) fail(back, "media_none_selected");
  const rows = await all<{ id: number; storage_key: string; size_bytes: number; student_id: number; status: string; submission_id: number }>(
    `SELECT p.id, p.storage_key, p.size_bytes, s.student_id, s.status, s.id AS submission_id
     FROM submission_pages p JOIN submissions s ON s.id=p.submission_id
     WHERE p.id = ANY($1::int[]) AND p.storage_key IS NOT NULL`,
    [ids],
  );
  for (const r of rows) assertStudentAccess(u, r.student_id);
  const ok = rows.filter((r) => !BUSY_STATUSES.includes(r.status));
  if (ok.length === 0) fail(back, rows.length ? "media_busy" : "media_none_selected");
  const bytes = ok.reduce((a, r) => a + r.size_bytes, 0);
  await tx(async (c) => {
    // Re-check the busy state inside the transaction so a regrade queued meanwhile keeps its files.
    await exec(
      `UPDATE submission_pages p SET storage_key=NULL, deleted_at=now(), deleted_by=$2
       FROM submissions s WHERE s.id=p.submission_id AND p.id = ANY($1::int[]) AND p.storage_key IS NOT NULL AND s.status <> ALL($3::text[])`,
      [ok.map((r) => r.id), u.userId, BUSY_STATUSES],
      c,
    );
    await audit(u.userId, "media.delete", "submission_page", undefined, { pages: ok.map((r) => r.id), submissions: [...new Set(ok.map((r) => r.submission_id))], bytes, skipped_busy: rows.length - ok.length }, c);
  });
  // Files are removed only after the rows are committed; a leftover file is harmless (never served again).
  const still = new Set((await all<{ storage_key: string }>("SELECT storage_key FROM submission_pages WHERE storage_key = ANY($1::text[])", [ok.map((r) => r.storage_key)])).map((r) => r.storage_key));
  let failed = 0;
  for (const r of ok) {
    if (still.has(r.storage_key)) continue;
    try {
      deleteFile(r.storage_key);
    } catch {
      failed++;
    }
  }
  if (failed) await audit(u.userId, "media.delete_files_failed", "submission_page", undefined, { failed });
  done(back, rows.length > ok.length ? "media_deleted_some_busy" : "media_deleted");
}
