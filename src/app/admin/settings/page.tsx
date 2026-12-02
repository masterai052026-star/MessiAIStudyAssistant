import { requireUser } from "@/lib/auth";
import { getT, nameOf } from "@/i18n/server";
import { getSetting, all } from "@/lib/db";
import { SETTING_ENABLED, SETTING_SKILL, SETTING_TRIGGER, skillSettingFor, SKILL_INSTRUCTIONS } from "@/lib/gemini";
import { Flash } from "@/components/ui";
import { PasswordForm } from "@/components/PasswordForm";
import { setAiModeAction, setUploadLimitsAction, setStudentGeminiAction, setNotifyAction, sendTestEmailAction, setResultVisibilityAction } from "@/app/actions/admin";
import { getVisibility } from "@/lib/result-visibility";
import { smtpConfigured } from "@/lib/notify";
import { apiReadiness } from "@/lib/ai";
import { findModel } from "@/lib/llm-catalog";
import Link from "next/link";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const u = await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const mode = await getSetting("ai_mode", "manual");
  const ready = await apiReadiness();
  const visibility = await getVisibility();
  const modelLabel = ready.provider ? findModel(ready.provider.model)?.label ?? ready.provider.model : "—";
  const subjects = await all<{ code: string; name_vi: string; name_en: string }>("SELECT DISTINCT ON (code) code, name_vi, name_en FROM subjects ORDER BY code, id");
  const parentEmail = await getSetting("parent_email", "");
  const notifyOn = (await getSetting("notify_on_submit", "false")) === "true";
  const smtpOk = smtpConfigured();
  const geminiOn = (await getSetting(SETTING_ENABLED, "false")) === "true";
  const trigger = await getSetting(SETTING_TRIGGER, "/");
  const skillDefault = await getSetting(SETTING_SKILL);
  const skillBySubject = Object.fromEntries(await Promise.all(subjects.map(async (s) => [s.code, await getSetting(skillSettingFor(s.code))] as const)));
  return (
    <>
      <h1>{t("nav.settings")}</h1>
      <Flash t={t} sp={sp} />
      <div className="grid">
        <section className="card" id="grading">
          <h2 style={{ marginTop: 0 }}>{t("settings.ai_mode")}</h2>
          <p className="muted">{t("settings.ai_mode_hint")}</p>
          <form action={setAiModeAction} className="stack">
            <fieldset>
              <legend>{t("settings.grading_mode")}</legend>
              {(["manual", "mock", "api", "local"] as const).map((m) => (
                <label key={m} className="check" style={m === "local" ? { opacity: 0.55 } : undefined}>
                  <input type="radio" name="ai_mode" value={m} defaultChecked={mode === m} disabled={m === "local" || (m === "api" && !ready.ready && mode !== "api")} />
                  <span>
                    <strong>{t(`aimode.${m}`)}</strong>
                    {m === "api" && ` (${modelLabel})`} — <span className="muted">{t(`aimode_desc.${m}`)}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="readiness" aria-label={t("settings.api_ready_title")}>
              <strong>{t("settings.api_ready_title")}</strong>
              <ul>
                {([
                  ["keySet", "settings.ready_key"],
                  ["enabled", "settings.ready_enabled"],
                  ["approved", "settings.ready_approved"],
                  ["budget", "settings.ready_budget"],
                ] as const).map(([k, label]) => (
                  <li key={k} className={ready[k] ? "ok" : "no"}>
                    {ready[k] ? "✔" : "✘"} {t(label)}
                  </li>
                ))}
              </ul>
              <Link href="/admin/ai-usage">{t("settings.open_budget")}</Link>
            </div>
            <button className="btn" type="submit">
              {t("common.save")}
            </button>
          </form>
        </section>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("settings.uploads")}</h2>
          <form action={setUploadLimitsAction} className="stack">
            <label>
              {t("settings.max_upload_mb")}
              <input name="max_upload_mb" type="number" min={1} max={25} defaultValue={await getSetting("max_upload_mb", "10")} />
            </label>
            <label>
              {t("settings.max_pages")}
              <input name="max_pages" type="number" min={1} max={30} defaultValue={await getSetting("max_pages", "10")} />
            </label>
            <button className="btn" type="submit">
              {t("common.save")}
            </button>
          </form>
        </section>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>{t("profile.change_password")}</h2>
          <p className="muted">
            {u.displayName} ({u.username})
          </p>
          <PasswordForm t={t} />
        </section>
      </div>
      <section className="card" id="visibility">
        <h2>{t("vis.title")}</h2>
        <p className="muted">{t("vis.hint")}</p>
        <form action={setResultVisibilityAction} className="stack" style={{ maxWidth: "none" }}>
          <fieldset>
            <legend>{t("vis.legend")}</legend>
            {(["show_pending", "auto_accept", "parent_first"] as const).map((v) => (
              <label key={v} className="check">
                <input type="radio" name="visibility" value={v} defaultChecked={visibility === v} />
                <span>
                  <strong>{t(`vis.${v}`)}</strong>
                  {v === "show_pending" && <span className="badge badge-accepted" style={{ marginLeft: "0.4rem" }}>{t("vis.recommended")}</span>}
                  <br />
                  <span className="muted">{t(`vis.${v}_desc`)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {visibility !== "auto_accept" && (
            <label className="check">
              <input type="checkbox" name="confirm_auto" />
              <span>{t("vis.confirm_auto")}</span>
            </label>
          )}
          <p className="muted" style={{ fontSize: "0.85rem" }}>{t("vis.applies")}</p>
          <button className="btn" type="submit">
            {t("common.save")}
          </button>
        </form>
      </section>
      <section className="card" id="notify">
        <h2>{t("notify.title")}</h2>
        <p className="muted">{t("notify.hint")}</p>
        <p>
          {t("notify.smtp")}: {smtpOk ? <strong style={{ color: "var(--ok)" }}>{t("notify.smtp_ok")}</strong> : <strong style={{ color: "var(--danger)" }}>{t("notify.smtp_missing")}</strong>}
        </p>
        <form action={setNotifyAction} className="stack">
          <label>
            {t("notify.email")}
            <input name="parent_email" type="email" defaultValue={parentEmail} placeholder="ten@gmail.com" maxLength={254} autoComplete="email" />
          </label>
          <label className="check">
            <input type="checkbox" name="notify_on_submit" defaultChecked={notifyOn} />
            <span>{t("notify.enable")}</span>
          </label>
          <button className="btn" type="submit">
            {t("common.save")}
          </button>
        </form>
        <form action={sendTestEmailAction} style={{ marginTop: "0.6rem" }}>
          <button className="btn btn-ghost btn-small" type="submit" disabled={!smtpOk || !parentEmail}>
            {t("notify.test")}
          </button>
        </form>
        <details style={{ marginTop: "0.75rem" }}>
          <summary>{t("notify.setup")}</summary>
          <p className="muted">{t("notify.setup_hint")}</p>
          <pre className="pre" style={{ fontSize: "0.82rem" }}>{["SMTP_HOST=smtp.gmail.com","SMTP_PORT=465","SMTP_USER=ten@gmail.com","SMTP_PASS=<mat-khau-ung-dung-16-ky-tu>","SMTP_FROM=Smart Learning AI <ten@gmail.com>","APP_BASE_URL=http://localhost:3002"].join("\n")}</pre>
        </details>
      </section>
      <details className="card" id="gemini" open={geminiOn}>
        <summary>
          <strong>{t("gemset.title")}</strong> <span className="badge badge-muted">{t("gemset.optional")}</span>{" "}
          <span className="muted">— {geminiOn ? t("gemset.on") : t("gemset.off")}</span>
        </summary>
        <p className="muted" style={{ marginTop: "0.75rem" }}>{t("gemset.hint")}</p>
        <p className="flash flash-warn">{t("gemset.vs_api")}</p>
        <form action={setStudentGeminiAction} className="stack" style={{ maxWidth: "none" }}>
          <label className="check">
            <input type="checkbox" name="enabled" defaultChecked={geminiOn} />
            <span>
              <strong>{t("gemset.enable")}</strong> — <span className="muted">{geminiOn ? t("gemset.on") : t("gemset.off")}</span>
            </span>
          </label>
          {!geminiOn && (
            <label className="check">
              <input type="checkbox" name="confirm" />
              <span>{t("gemset.confirm")}</span>
            </label>
          )}
          <div className="grid">
            <label>
              {t("gemset.skill_default")}
              <span className="hint">{t("gemset.skill_hint")}</span>
              <input name="skill_default" defaultValue={skillDefault} placeholder="cham-bai-lop5" maxLength={60} />
            </label>
            <label>
              {t("gemset.trigger")}
              <span className="hint">{t("gemset.trigger_hint")}</span>
              <select name="trigger" defaultValue={trigger}>
                <option value="/">/</option>
                <option value="@">@</option>
              </select>
            </label>
          </div>
          <details>
            <summary>{t("gemset.per_subject")}</summary>
            <div className="grid" style={{ marginTop: "0.75rem" }}>
              {subjects.map((s) => (
                <label key={s.code}>
                  {nameOf(s, locale)}
                  <input name={`skill_${s.code}`} defaultValue={skillBySubject[s.code] ?? ""} placeholder={t("gemset.use_default")} maxLength={60} />
                </label>
              ))}
            </div>
          </details>
          <button className="btn" type="submit">
            {t("common.save")}
          </button>
        </form>
        <details style={{ marginTop: "1rem" }}>
          <summary>{t("gemset.instructions")}</summary>
          <p className="muted">{t("gemset.instructions_hint")}</p>
          <pre className="pre" style={{ fontSize: "0.82rem" }}>{SKILL_INSTRUCTIONS}</pre>
        </details>
      </details>
    </>
  );
}
