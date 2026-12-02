// Parent e-mail notification when a submission is ready for review (owner request 2026-12-02).
// SMTP credentials live only in .env (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM); APP_BASE_URL for links.
import nodemailer from "nodemailer";
import { one, getSetting } from "./db";
import { audit } from "./audit";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isValidEmail = (s: string) => s.length <= 254 && EMAIL_RE.test(s);

export function smtpConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function transport() {
  const port = Number(process.env.SMTP_PORT || 465);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

function baseUrl(): string {
  return (process.env.APP_BASE_URL || `http://localhost:${process.env.PORT || 3002}`).replace(/\/$/, "");
}

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  if (!smtpConfigured()) throw new Error("smtp_not_configured");
  await transport().sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text });
}

/** E-mail the parent that a submission is waiting for review (with the AI draft score if any). Never throws. */
export async function notifyParentGraded(submissionId: number): Promise<void> {
  try {
    if ((await getSetting("notify_on_submit", "false")) !== "true") return;
    const to = await getSetting("parent_email", "");
    if (!isValidEmail(to) || !smtpConfigured()) return;
    const s = await one<{ id: number; status: string; student: string; subject: string; question_text: string | null; score: number | null; max_score: number | null; source: string | null; rstatus: string | null; job_error: string | null }>(
      `SELECT s.id, s.status, us.display_name AS student, sj.name_vi AS subject, s.question_text,
         r.score, r.max_score, r.source, r.rstatus,
         (SELECT error FROM grading_jobs j WHERE j.submission_id=s.id ORDER BY j.id DESC LIMIT 1) AS job_error
       FROM submissions s JOIN students st ON st.id=s.student_id JOIN users us ON us.id=st.user_id JOIN subjects sj ON sj.id=s.subject_id
       LEFT JOIN LATERAL (SELECT score, max_score, source, status AS rstatus FROM grading_results WHERE submission_id=s.id AND status IN ('pending_review','accepted') ORDER BY revision DESC LIMIT 1) r ON true
       WHERE s.id=$1`,
      [submissionId],
    );
    const autoAccepted = s?.status === "accepted" && s.rstatus === "accepted" && s.source === "ai";
    if (!s || (s.status !== "awaiting_review" && !autoAccepted)) return;
    const draft = autoAccepted
      ? `AI (Claude) đã chấm và TỰ ĐỘNG chấp nhận: ${Number(s.score)} / ${Number(s.max_score)}. Bạn vẫn có thể sửa điểm.`
      : s.source === "ai" && s.score !== null
        ? `AI (Claude) chấm nháp: ${Number(s.score)} / ${Number(s.max_score)} — cần bạn duyệt.`
        : s.job_error
          ? `AI chưa chấm được (${s.job_error}). Bạn chấm tay giúp con nhé.`
          : "Bài đang chờ bạn chấm.";
    const text = [
      `${s.student} vừa nộp bài môn ${s.subject} (bài #${s.id}).`,
      s.question_text ? `Đề bài: ${s.question_text.slice(0, 200)}` : null,
      draft,
      "",
      `Mở trang duyệt: ${baseUrl()}/admin/review/${s.id}`,
      "",
      "— Smart Learning AI",
    ]
      .filter((l) => l !== null)
      .join("\n");
    await sendMail(to, `[Smart Learning AI] ${s.student} đã nộp bài ${s.subject} #${s.id}`, text);
    await audit(null, "notify.email_sent", "submission", s.id);
  } catch (e) {
    await audit(null, "notify.email_failed", "submission", submissionId, { error: e instanceof Error ? e.message.slice(0, 200) : "error" }).catch(() => {});
  }
}
