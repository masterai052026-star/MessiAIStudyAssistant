import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { getSetting } from "@/lib/db";
import { providerUsage, type ProviderUsage } from "@/lib/ai";
import { currentPeriod } from "@/lib/quota";
import { CLAUDE_MODELS, forecastMonthEnd } from "@/lib/llm-catalog";
import { monthSummary, dailySpend, breakdown, recentCalls, type Breakdown } from "@/lib/ai-reports";
import { apiKeyConfigured } from "@/lib/llm-grader";
import { Flash, StatusBadge, Stat, Empty, fmtDateTime } from "@/components/ui";
import { DonutChart } from "@/components/DonutChart";
import { costSplit, tokenSplit, compactTokens, pctLabel } from "@/lib/budget-chart";
import { updateProviderAction, checkProviderKeyAction } from "@/app/actions/admin";
import type { T } from "@/i18n/server";

const usd = (v: number, d = 2) => `$${v.toFixed(v > 0 && v < 0.01 ? 4 : d)}`;

/** AI Budget & Usage Management (AI-01, AI-02, ADR-0005). */
export default async function AiBudgetPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireUser("admin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const period = currentPeriod();
  const [providers, sum, days, byModel, byStudent, bySubject, calls] = await Promise.all([
    providerUsage(period),
    monthSummary(),
    dailySpend(30),
    breakdown("model"),
    breakdown("student"),
    breakdown("subject"),
    recentCalls(50),
  ]);
  const mode = await getSetting("ai_mode", "manual");
  const forecast = forecastMonthEnd(sum.spent);
  const pct = sum.limit > 0 ? Math.round((sum.spent / sum.limit) * 100) : null;
  const avg = sum.ok_calls > 0 ? sum.spent / sum.ok_calls : null;
  const maxDay = Math.max(0.0001, ...days.map((d) => d.cost));
  const money = costSplit(sum.spent, sum.limit);
  const tok = tokenSplit(sum.input_tokens, sum.output_tokens, sum.spent, sum.limit, sum.token_limit);

  return (
    <>
      <div className="page-head">
        <h1>{t("nav.ai_usage")}</h1>
        <p>{t("aib.intro", { period })}</p>
      </div>
      <Flash t={t} sp={sp} />
      <p className={`flash ${mode === "api" ? "flash-ok" : "flash-warn"}`}>
        {t("aib.mode_now", { mode: t(`aimode.${mode}` as never) })} <Link href="/admin/settings">{t("aib.change_mode")}</Link>
      </p>

      <div className="stats">
        <Stat label={t("aib.spent_month")} value={usd(sum.spent)} hint={sum.limit > 0 ? t("aib.of_limit", { limit: usd(sum.limit), pct: pct ?? 0 }) : t("aib.no_limit")} />
        <Stat label={t("aib.today")} value={usd(sum.today)} />
        <Stat label={t("aib.forecast")} value={usd(forecast)} hint={sum.limit > 0 && forecast > sum.limit ? t("aib.forecast_over") : undefined} />
        <Stat label={t("aib.graded")} value={sum.ok_calls} hint={sum.failed_calls ? t("aib.failed_n", { n: sum.failed_calls }) : undefined} />
        <Stat label={t("aib.avg_cost")} value={avg === null ? "—" : usd(avg, 4)} />
        <Stat label={t("aib.tokens")} value={`${(sum.input_tokens / 1000).toFixed(1)}k / ${(sum.output_tokens / 1000).toFixed(1)}k`} hint={t("aib.tokens_hint")} />
      </div>

      <div className="budget-top">
      <section className="card">
        <h2>{t("aib.chart_title")}</h2>
        <div className="donut-row">
          <div>
            <h3>{t("aib.chart_money")}</h3>
            {money.pct === null ? (
              <p className="muted">{t("aib.no_limit")}</p>
            ) : (
              <DonutChart
                ariaLabel={t("aib.chart_money_aria", { used: usd(money.used, 4), limit: usd(sum.limit), pct: pctLabel(money.pct) })}
                center={pctLabel(money.pct)}
                centerSub={t("aib.chart_of_budget")}
                slices={[
                  { label: t("aib.chart_used"), value: money.used, display: usd(money.used, 4), kind: "series1" },
                  { label: t("aib.chart_left"), value: money.remaining, display: usd(money.remaining), kind: "track" },
                ]}
              />
            )}
            {money.over && <p className="flash flash-error">{t("aib.chart_over")}</p>}
            {money.pct !== null && <p className="muted small">{t("aib.chart_money_note", { limit: usd(sum.limit) })}</p>}
          </div>
          <div>
            <h3>{t("aib.chart_tokens")}</h3>
            <DonutChart
              ariaLabel={t("aib.chart_tokens_aria", { input: compactTokens(tok.input), output: compactTokens(tok.output), left: tok.remaining === null ? "—" : compactTokens(tok.remaining) })}
              center={tok.pct === null ? compactTokens(tok.input + tok.output) : pctLabel(tok.pct)}
              centerSub={tok.pct === null ? t("aib.chart_tokens_unit") : t("aib.chart_of_budget")}
              slices={[
                { label: t("aib.chart_input"), value: tok.input, display: `${compactTokens(tok.input)} ${t("aib.chart_tokens_unit")}`, kind: "series1" },
                { label: t("aib.chart_output"), value: tok.output, display: `${compactTokens(tok.output)} ${t("aib.chart_tokens_unit")}`, kind: "series2" },
                ...(tok.remaining === null
                  ? []
                  : [{ label: tok.estimated ? t("aib.chart_left_est") : t("aib.chart_left"), value: tok.remaining, display: `${tok.estimated ? "≈ " : ""}${compactTokens(tok.remaining)} ${t("aib.chart_tokens_unit")}`, kind: "track" as const }]),
              ]}
            />
            <p className="muted small">
              {tok.remaining === null ? t("aib.chart_tokens_none") : tok.estimated ? t("aib.chart_tokens_est_note") : t("aib.chart_tokens_limit_note")}
            </p>
          </div>
        </div>
      </section>

      <section className="card calls-card">
        <h2>{t("aib.calls")}</h2>
        {calls.length === 0 ? (
          <Empty>{t("aib.no_calls")}</Empty>
        ) : (
          <div className="table-wrap calls-scroll">
            <table className="calls-table">
              <thead>
                <tr>
                  <th>{t("common.date")}</th>
                  <th>{t("aib.col_submission")}</th>
                  <th>{t("aib.tokens_io")}</th>
                  <th>{t("aib.cost")}</th>
                  <th>{t("aib.outcome")}</th>
                </tr>
              </thead>
              <tbody>
                {calls.map((c) => (
                  <tr key={c.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(c.created_at, locale)}</td>
                    <td>
                      {c.submission_id ? <Link href={`/admin/review/${c.submission_id}`}>#{c.submission_id}</Link> : "—"}
                      <div className="muted small">
                        {[c.subject, c.student].filter(Boolean).join(" · ") || "—"}
                      </div>
                    </td>
                    <td title={c.model ?? c.provider}>
                      {c.input_tokens === null ? "—" : `${c.input_tokens} / ${c.output_tokens}`}
                      {c.latency_ms !== null && <div className="muted small">{(c.latency_ms / 1000).toFixed(1)}s · {c.model ?? c.provider}</div>}
                    </td>
                    <td>{c.status === "reserved" ? `${usd(c.reserved_cost, 4)}*` : c.cost === null ? "—" : usd(c.cost, 4)}</td>
                    <td>
                      <StatusBadge t={t} status={c.outcome ? `out_${c.outcome}` : c.status} />
                      {c.error && <div className="muted small" style={{ overflowWrap: "anywhere" }}>{c.error}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted small" style={{ marginBottom: 0 }}>{t("aib.reserved_note")}</p>
      </section>
      </div>

      <section className="card">
        <h2>{t("aib.daily")}</h2>
        <div className="spark" role="img" aria-label={t("aib.daily_aria")}>
          {days.map((d) => (
            <span key={d.day} className="spark-bar" style={{ height: `${Math.max(2, (d.cost / maxDay) * 100)}%` }} title={`${d.day}: ${usd(d.cost, 4)} · ${d.calls}`} />
          ))}
        </div>
        <div className="spread muted" style={{ fontSize: "0.8rem" }}>
          <span>{days[0]?.day}</span>
          <span>{t("aib.max_day", { v: usd(maxDay === 0.0001 ? 0 : maxDay, 4) })}</span>
          <span>{days[days.length - 1]?.day}</span>
        </div>
      </section>

      <h2>{t("aib.providers")}</h2>
      {providers
        .filter((p) => p.api_type === "anthropic")
        .map((p) => (
          <ApiProviderCard key={p.id} t={t} p={p} />
        ))}
      <div className="grid" style={{ marginTop: "var(--space)" }}>
        {providers
          .filter((p) => p.api_type !== "anthropic")
          .map((p) => (
            <BasicProviderCard key={p.id} t={t} p={p} />
          ))}
      </div>

      <h2>{t("aib.breakdown")}</h2>
      <div className="grid">
        <BreakdownTable t={t} title={t("aib.by_model")} rows={byModel} />
        <BreakdownTable t={t} title={t("aib.by_student")} rows={byStudent} />
        <BreakdownTable t={t} title={t("aib.by_subject")} rows={bySubject} />
      </div>


      <section className="card" style={{ marginTop: "1rem" }}>
        <h2>{t("aib.protect")}</h2>
        <ol>
          <li>{t("aib.protect_1")}</li>
          <li>{t("aib.protect_2")}</li>
          <li>{t("aib.protect_3")}</li>
          <li>{t("aib.protect_4")}</li>
        </ol>
      </section>
    </>
  );
}

function ApiProviderCard({ t, p }: { t: T; p: ProviderUsage }) {
  const keyOk = apiKeyConfigured(p);
  return (
    <section className="card provider-wide">
      <div className="spread">
        <h3 style={{ margin: 0 }}>
          {p.name} {p.paid && <span className="badge badge-warn80">{t("ai.paid")}</span>}
        </h3>
        <StatusBadge t={t} status={p.level} />
      </div>
      <div className="provider-top">
        <div>
          <p className="muted" style={{ margin: "0 0 0.4rem" }}>
            {t("aib.used", { used: usd(p.used_cost, 4), limit: usd(Number(p.monthly_cost_limit)) })}
            {p.ratio !== null && ` · ${Math.round(p.ratio * 100)}%`}
          </p>
          {p.ratio !== null && (
            <div className="meter" aria-hidden="true">
              <span style={{ width: `${Math.min(100, p.ratio * 100)}%` }} />
            </div>
          )}
        </div>
        <div className="provider-key">
          <p className="muted" style={{ margin: 0 }}>
            {t("ai.secret_ref")}: <code>{p.secret_env_var}</code> — {keyOk ? <strong style={{ color: "var(--ok)" }}>{t("ai.secret_set")}</strong> : <strong style={{ color: "var(--danger)" }}>{t("ai.secret_missing")}</strong>}
          </p>
          <form action={checkProviderKeyAction}>
            <input type="hidden" name="provider_id" value={p.id} />
            <button className="btn btn-ghost btn-small" type="submit" disabled={!keyOk}>
              {t("aib.check_key")}
            </button>
          </form>
        </div>
        {/* The model select sits in the top row but belongs to the settings form below (form attribute). */}
        <label className="provider-model">
          {t("aib.model")}
          <select name="model" defaultValue={p.model} form={`provider-form-${p.id}`}>
            {CLAUDE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} — ${m.inputPerMTok} / ${m.outputPerMTok} {t("aib.per_mtok")}
              </option>
            ))}
          </select>
          <span className="hint">{t("aib.model_hint", { cin: Number(p.input_price_per_mtok), cout: Number(p.output_price_per_mtok) })}</span>
        </label>
      </div>
      <form id={`provider-form-${p.id}`} action={updateProviderAction} className="provider-form">
        <input type="hidden" name="provider_id" value={p.id} />
        <div className="provider-fields">
          <label>
            {t("aib.monthly_limit")}
            <input name="monthly_cost_limit" type="number" min={0} max={1000} step="0.01" defaultValue={Number(p.monthly_cost_limit)} />
          </label>
          <label>
            {t("aib.daily_limit")}
            <input name="daily_cost_limit" type="number" min={0} max={1000} step="0.01" defaultValue={Number(p.daily_cost_limit)} />
          </label>
          <label>
            {t("aib.per_student")}
            <input name="per_student_daily_calls" type="number" min={0} max={500} defaultValue={p.per_student_daily_calls} />
          </label>
          <label>
            {t("aib.max_pages")}
            <input name="max_pages_per_call" type="number" min={1} max={20} defaultValue={p.max_pages_per_call} />
          </label>
          <label>
            {t("aib.max_out")}
            <input name="max_output_tokens" type="number" min={1000} max={64000} step={500} defaultValue={p.max_output_tokens} />
          </label>
          <label>
            {t("aib.effort")}
            <select name="effort" defaultValue={p.effort}>
              <option value="low">{t("aib.effort_low")}</option>
              <option value="medium">{t("aib.effort_medium")}</option>
              <option value="high">{t("aib.effort_high")}</option>
            </select>
          </label>
          <label>
            {t("ai.token_limit")}
            <input name="monthly_token_limit" type="number" min={0} defaultValue={p.monthly_token_limit} />
          </label>
        </div>
        <div className="provider-actions">
          <div className="provider-checks">
            <label className="check">
              <input type="checkbox" name="enabled" defaultChecked={p.enabled} />
              <span>{t("ai.enabled")}</span>
            </label>
            <label className="check">
              <input type="checkbox" name="child_data_approved" defaultChecked={p.child_data_approved} />
              <span>{t("ai.child_approved")}</span>
            </label>
            {(!p.enabled || !p.child_data_approved) && (
              <label className="check">
                <input type="checkbox" name="confirm" />
                <span>{t("aib.confirm")}</span>
              </label>
            )}
          </div>
          <div className="row" style={{ alignItems: "center", gap: "1rem" }}>
            {p.terms_url && (
              <a href={p.terms_url} target="_blank" rel="noopener noreferrer" className="small">
                {t("aib.terms")}
              </a>
            )}
            <button className="btn" type="submit">
              {t("common.save")}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}

function BasicProviderCard({ t, p }: { t: T; p: ProviderUsage }) {
  return (
    <section className="card">
      <div className="spread">
        <h3 style={{ margin: 0 }}>{p.name}</h3>
        <StatusBadge t={t} status={p.level} />
      </div>
      <p className="muted">
        {t(`aimode.${p.mode}` as never)} · {t(`aimode_desc.${p.mode}` as never)}
      </p>
      <p className="muted">{t("aib.calls_n", { n: p.calls })}</p>
    </section>
  );
}

function BreakdownTable({ t, title, rows }: { t: T; title: string; rows: Breakdown[] }) {
  return (
    <section className="card">
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      {rows.length === 0 ? (
        <Empty>{t("aib.no_calls")}</Empty>
      ) : (
        <table>
          <thead>
            <tr>
              <th />
              <th>{t("aib.calls_short")}</th>
              <th>{t("aib.cost")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>{r.key}</td>
                <td>{r.calls}</td>
                <td>{usd(r.cost, 4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
