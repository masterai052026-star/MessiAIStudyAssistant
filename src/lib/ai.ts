// AI-01 provider gating + AI-02 budget reservation (DB side). See src/lib/quota.ts for the rules.
import { one, all, exec, type Queryable, pool } from "./db";
import { budgetLevel, canReserve, currentPeriod, type BudgetInput, type BudgetLevel } from "./quota";

export type AiMode = "manual" | "mock" | "local" | "api";

export interface Provider {
  id: number;
  name: string;
  mode: AiMode;
  model: string;
  child_data_approved: boolean;
  paid: boolean;
  enabled: boolean;
  secret_env_var: string | null;
  monthly_token_limit: number;
  monthly_cost_limit: number;
  currency: string;
  api_type: "none" | "anthropic";
  input_price_per_mtok: number;
  output_price_per_mtok: number;
  daily_cost_limit: number;
  per_student_daily_calls: number;
  max_pages_per_call: number;
  max_output_tokens: number;
  effort: "low" | "medium" | "high";
  terms_url: string | null;
  notes: string | null;
}

export interface ProviderUsage extends Provider {
  used_tokens: number;
  used_cost: number;
  reserved_tokens: number;
  calls: number;
  level: BudgetLevel;
  ratio: number | null;
}

/** Child data may only go to an enabled provider that the owner explicitly approved for child use. */
export function providerBlockReason(p: Provider | undefined): string | null {
  if (!p) return "no_provider_for_mode";
  if (!p.enabled) return "provider_disabled";
  if (!p.child_data_approved) return "provider_not_approved_for_child_data";
  if (p.mode === "manual" || p.mode === "mock") return null;
  if (p.mode === "api" && p.api_type === "anthropic") {
    if (!process.env[p.secret_env_var || "ANTHROPIC_API_KEY"]) return "api_key_missing";
    if (p.paid && Number(p.monthly_cost_limit) <= 0) return "budget_stopped";
    return null;
  }
  return "provider_integration_not_implemented";
}

export async function providerForMode(mode: AiMode, q: Queryable = pool()): Promise<Provider | undefined> {
  return one<Provider>("SELECT * FROM ai_providers WHERE mode = $1 ORDER BY enabled DESC, id LIMIT 1", [mode], q);
}

export async function providerUsage(period = currentPeriod()): Promise<ProviderUsage[]> {
  const rows = await all<Provider & { used_tokens: number; used_cost: number; reserved_tokens: number; calls: number }>(
    `SELECT p.*,
       COALESCE(SUM(CASE WHEN u.status = 'settled' THEN COALESCE(u.input_tokens,0) + COALESCE(u.output_tokens,0)
                         WHEN u.status = 'reserved' THEN u.reserved_tokens ELSE 0 END), 0)::int AS used_tokens,
       COALESCE(SUM(CASE WHEN u.status = 'settled' THEN COALESCE(u.cost,0)
                         WHEN u.status = 'reserved' THEN u.reserved_cost ELSE 0 END), 0)::float AS used_cost,
       COALESCE(SUM(CASE WHEN u.status = 'reserved' THEN u.reserved_tokens ELSE 0 END), 0)::int AS reserved_tokens,
       COUNT(u.id) FILTER (WHERE u.status = 'settled')::int AS calls
     FROM ai_providers p LEFT JOIN ai_usage u ON u.provider_id = p.id AND u.period = $1
     GROUP BY p.id ORDER BY p.id`,
    [period],
  );
  return rows.map((r) => {
    const b = toBudget(r, r.used_tokens, r.used_cost);
    const lim: number[] = [];
    if (b.limitTokens > 0) lim.push(b.usedTokens / b.limitTokens);
    if (b.limitCost > 0) lim.push(b.usedCost / b.limitCost);
    return { ...r, level: budgetLevel(b), ratio: lim.length ? Math.max(...lim) : null };
  });
}

function toBudget(p: Provider, usedTokens: number, usedCost: number): BudgetInput {
  return { paid: p.paid, limitTokens: p.monthly_token_limit, limitCost: Number(p.monthly_cost_limit), usedTokens, usedCost };
}

/**
 * Reserve budget before a call (row-locks the provider so concurrent reservations serialise).
 * Must be called inside a transaction. Returns the usage row id, or a refusal reason.
 */
export async function reserve(
  q: Queryable,
  provider: Provider,
  jobId: number | null,
  tokens: number,
  cost: number,
  parentInitiated: boolean,
): Promise<{ ok: true; usageId: number } | { ok: false; reason: string }> {
  await q.query("SELECT id FROM ai_providers WHERE id = $1 FOR UPDATE", [provider.id]);
  const period = currentPeriod();
  const used = await one<{ t: number; c: number }>(
    `SELECT COALESCE(SUM(CASE WHEN status='settled' THEN COALESCE(input_tokens,0)+COALESCE(output_tokens,0)
                              WHEN status='reserved' THEN reserved_tokens ELSE 0 END),0)::int AS t,
            COALESCE(SUM(CASE WHEN status='settled' THEN COALESCE(cost,0)
                              WHEN status='reserved' THEN reserved_cost ELSE 0 END),0)::float AS c
     FROM ai_usage WHERE provider_id = $1 AND period = $2`,
    [provider.id, period],
    q,
  );
  const d = canReserve(toBudget(provider, used?.t ?? 0, used?.c ?? 0), tokens, cost, parentInitiated);
  if (!d.allowed) return { ok: false, reason: `budget_${d.reason}` };
  const row = await one<{ id: number }>(
    "INSERT INTO ai_usage (provider_id, job_id, period, status, reserved_tokens, reserved_cost) VALUES ($1,$2,$3,'reserved',$4,$5) RETURNING id",
    [provider.id, jobId, period, tokens, cost],
    q,
  );
  return { ok: true, usageId: row!.id };
}

/** Settle with measured values; unknown values stay NULL (never 0). */
export async function settle(q: Queryable, usageId: number, inputTokens: number | null, outputTokens: number | null, cost: number | null) {
  await exec("UPDATE ai_usage SET status='settled', input_tokens=$2, output_tokens=$3, cost=$4 WHERE id=$1 AND status='reserved'", [usageId, inputTokens, outputTokens, cost], q);
}

export async function release(q: Queryable, usageId: number) {
  await exec("UPDATE ai_usage SET status='released' WHERE id=$1 AND status='reserved'", [usageId], q);
}

export interface ApiReadiness { provider: Provider | undefined; keySet: boolean; enabled: boolean; approved: boolean; budget: boolean; ready: boolean }

/** Checklist shown in Settings before switching grading to the external API (ADR-0005). */
export async function apiReadiness(q: Queryable = pool()): Promise<ApiReadiness> {
  const p = await one<Provider>("SELECT * FROM ai_providers WHERE mode='api' AND api_type='anthropic' ORDER BY enabled DESC, id LIMIT 1", [], q);
  const keySet = !!p && !!process.env[p.secret_env_var || "ANTHROPIC_API_KEY"];
  const enabled = !!p?.enabled;
  const approved = !!p?.child_data_approved;
  const budget = !!p && Number(p.monthly_cost_limit) > 0;
  return { provider: p, keySet, enabled, approved, budget, ready: keySet && enabled && approved && budget };
}
