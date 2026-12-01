import { requireUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { providerUsage } from "@/lib/ai";
import { currentPeriod } from "@/lib/quota";
import { Flash, StatusBadge } from "@/components/ui";
import { updateProviderAction, addProviderAction } from "@/app/actions/admin";

/** AI-01/AI-02: providers, child-data approval, monthly budgets and live usage vs. thresholds. */
export default async function AiUsagePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireUser("admin");
  const { t } = await getT();
  const sp = await searchParams;
  const period = currentPeriod();
  const rows = await providerUsage(period);
  return (
    <>
      <h1>{t("nav.ai_usage")}</h1>
      <p className="muted">{t("ai.intro", { period })}</p>
      <Flash t={t} sp={sp} />
      <div className="table-wrap" style={{ marginBottom: "1rem" }}>
        <table>
          <thead>
            <tr>
              <th>{t("ai.provider")}</th>
              <th>{t("ai.mode")}</th>
              <th>{t("ai.calls")}</th>
              <th>{t("ai.tokens")}</th>
              <th>{t("ai.cost")}</th>
              <th>{t("ai.budget")}</th>
              <th>{t("ai.level")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.name}
                  <div className="muted">{p.model}</div>
                </td>
                <td>{t(`aimode.${p.mode}` as never)}</td>
                <td>{p.calls}</td>
                <td>
                  {p.used_tokens.toLocaleString()}
                  {p.reserved_tokens > 0 && <div className="muted">{t("ai.reserved", { n: p.reserved_tokens })}</div>}
                </td>
                <td>
                  {p.used_cost.toFixed(2)} {p.currency}
                </td>
                <td>
                  {p.monthly_token_limit > 0 ? `${p.monthly_token_limit.toLocaleString()} tok` : "—"}
                  {Number(p.monthly_cost_limit) > 0 ? ` · ${Number(p.monthly_cost_limit).toFixed(2)} ${p.currency}` : ""}
                  {p.ratio !== null && (
                    <div className="meter" aria-hidden="true" style={{ marginTop: 4 }}>
                      <span style={{ width: `${Math.min(100, p.ratio * 100)}%` }} />
                    </div>
                  )}
                </td>
                <td>
                  <StatusBadge t={t} status={p.level} />
                  {p.ratio !== null && <div className="muted">{Math.round(p.ratio * 100)}%</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">{t("ai.thresholds")}</p>

      <h2>{t("ai.configure")}</h2>
      <div className="grid">
        {rows.map((p) => (
          <form key={p.id} action={updateProviderAction} className="card stack">
            <h3 style={{ marginTop: 0 }}>
              {p.name} {p.paid && <span className="badge badge-warn80">{t("ai.paid")}</span>}
            </h3>
            <input type="hidden" name="provider_id" value={p.id} />
            <p className="muted">
              {t("ai.secret_ref")}: {p.secret_env_var ? <code>{p.secret_env_var}</code> : "—"} {p.secret_env_var && `(${process.env[p.secret_env_var] ? t("ai.secret_set") : t("ai.secret_missing")})`}
            </p>
            <label className="check">
              <input type="checkbox" name="enabled" defaultChecked={p.enabled} /> {t("ai.enabled")}
            </label>
            <label className="check">
              <input type="checkbox" name="child_data_approved" defaultChecked={p.child_data_approved} disabled={false} /> {t("ai.child_approved")}
            </label>
            <label>
              {t("ai.token_limit")}
              <input name="monthly_token_limit" type="number" min={0} defaultValue={p.monthly_token_limit} />
            </label>
            <label>
              {t("ai.cost_limit", { cur: p.currency })}
              <input name="monthly_cost_limit" type="number" min={0} step="0.01" defaultValue={Number(p.monthly_cost_limit)} />
            </label>
            <label className="check">
              <input type="checkbox" name="confirm" /> {t("ai.confirm_text")}
            </label>
            <button className="btn btn-secondary" type="submit">
              {t("common.save")}
            </button>
          </form>
        ))}
      </div>

      <details className="card">
        <summary>{t("ai.add_provider")}</summary>
        <p className="muted">{t("ai.add_provider_hint")}</p>
        <form action={addProviderAction} className="stack">
          <label>
            {t("ai.provider")}
            <input name="name" required maxLength={80} />
          </label>
          <label>
            {t("ai.mode")}
            <select name="mode">
              <option value="local">{t("aimode.local")}</option>
              <option value="api">{t("aimode.api")}</option>
            </select>
          </label>
          <label>
            {t("ai.model")}
            <input name="model" required maxLength={120} />
          </label>
          <label>
            {t("ai.secret_ref")}
            <span className="hint">{t("ai.secret_hint")}</span>
            <input name="secret_env_var" pattern="[A-Z][A-Z0-9_]{1,63}" placeholder="PROVIDER_API_KEY" />
          </label>
          <label className="check">
            <input type="checkbox" name="paid" /> {t("ai.paid")}
          </label>
          <button className="btn btn-secondary" type="submit">
            {t("common.add")}
          </button>
        </form>
      </details>
    </>
  );
}
