// AI Budget & Usage reports (ADR-0005). Spend = settled cost + still-reserved cost; current UTC month.
import { all, one } from "./db";

const SPEND = "CASE WHEN u.status='settled' THEN COALESCE(u.cost,0) WHEN u.status='reserved' THEN u.reserved_cost ELSE 0 END";
const MONTH = "u.created_at >= date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'";

export interface MonthSummary { spent: number; today: number; calls: number; ok_calls: number; failed_calls: number; input_tokens: number; output_tokens: number; limit: number; token_limit: number }

export async function monthSummary(): Promise<MonthSummary> {
  return (await one<MonthSummary>(
    `SELECT
       COALESCE((SELECT SUM(${SPEND}) FROM ai_usage u WHERE ${MONTH}),0)::float AS spent,
       COALESCE((SELECT SUM(${SPEND}) FROM ai_usage u WHERE u.created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'),0)::float AS today,
       (SELECT COUNT(*) FROM ai_usage u WHERE ${MONTH} AND u.status <> 'released' AND u.model IS NOT NULL)::int AS calls,
       (SELECT COUNT(*) FROM ai_usage u WHERE ${MONTH} AND u.outcome='ok')::int AS ok_calls,
       (SELECT COUNT(*) FROM ai_usage u WHERE ${MONTH} AND u.outcome IN ('error','refusal','invalid_output'))::int AS failed_calls,
       COALESCE((SELECT SUM(u.input_tokens) FROM ai_usage u WHERE ${MONTH}),0)::int AS input_tokens,
       COALESCE((SELECT SUM(u.output_tokens) FROM ai_usage u WHERE ${MONTH}),0)::int AS output_tokens,
       COALESCE((SELECT SUM(monthly_cost_limit) FROM ai_providers WHERE paid),0)::float AS limit,
       COALESCE((SELECT SUM(monthly_token_limit) FROM ai_providers WHERE paid),0)::float AS token_limit`,
  ))!;
}

export async function dailySpend(days = 30): Promise<{ day: string; cost: number; calls: number }[]> {
  return all(
    `SELECT to_char(d::date, 'YYYY-MM-DD') AS day,
       COALESCE(SUM(${SPEND}),0)::float AS cost,
       COUNT(u.id) FILTER (WHERE u.model IS NOT NULL AND u.status <> 'released')::int AS calls
     FROM generate_series((now() AT TIME ZONE 'UTC')::date - ($1::int - 1), (now() AT TIME ZONE 'UTC')::date, interval '1 day') d
     LEFT JOIN ai_usage u ON (u.created_at AT TIME ZONE 'UTC')::date = d::date
     GROUP BY d ORDER BY d`,
    [days],
  );
}

export interface Breakdown { key: string; calls: number; cost: number; input_tokens: number; output_tokens: number }

export async function breakdown(by: "model" | "student" | "subject"): Promise<Breakdown[]> {
  const join =
    by === "student"
      ? "LEFT JOIN students st ON st.id=u.student_id LEFT JOIN users us ON us.id=st.user_id"
      : by === "subject"
        ? "LEFT JOIN subjects sj ON sj.id=u.subject_id"
        : "";
  const key = by === "student" ? "COALESCE(us.display_name, '—')" : by === "subject" ? "COALESCE(sj.name_vi, '—')" : "COALESCE(u.model, p.name)";
  return all<Breakdown>(
    `SELECT ${key} AS key, COUNT(*) FILTER (WHERE u.status <> 'released')::int AS calls, COALESCE(SUM(${SPEND}),0)::float AS cost,
       COALESCE(SUM(u.input_tokens),0)::int AS input_tokens, COALESCE(SUM(u.output_tokens),0)::int AS output_tokens
     FROM ai_usage u JOIN ai_providers p ON p.id=u.provider_id ${join}
     WHERE ${MONTH} AND p.mode='api' GROUP BY 1 ORDER BY cost DESC, calls DESC`,
  );
}

export interface CallRow {
  id: number; created_at: Date; status: string; outcome: string | null; model: string | null; provider: string; student: string | null; subject: string | null;
  submission_id: number | null; input_tokens: number | null; output_tokens: number | null; cost: number | null; reserved_cost: number; latency_ms: number | null; error: string | null;
}

export async function recentCalls(limit = 50): Promise<CallRow[]> {
  return all<CallRow>(
    `SELECT u.id, u.created_at, u.status, u.outcome, u.model, p.name AS provider, us.display_name AS student, sj.name_vi AS subject,
       u.submission_id, u.input_tokens, u.output_tokens, u.cost::float AS cost, u.reserved_cost::float AS reserved_cost, u.latency_ms, u.error
     FROM ai_usage u JOIN ai_providers p ON p.id=u.provider_id
     LEFT JOIN students st ON st.id=u.student_id LEFT JOIN users us ON us.id=st.user_id LEFT JOIN subjects sj ON sj.id=u.subject_id
     WHERE p.mode='api' ORDER BY u.id DESC LIMIT $1`,
    [limit],
  );
}
