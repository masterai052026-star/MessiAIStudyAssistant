// Pure helpers for the AI Budget donut charts (AI-01). Unit-tested in tests/unit/budget-chart.test.ts.

export interface CostSplit { used: number; remaining: number; pct: number | null; over: boolean }

/** Money spent this month against the monthly budget (no budget -> pct null). */
export function costSplit(spent: number, limit: number): CostSplit {
  const used = Math.max(0, spent);
  if (!(limit > 0)) return { used, remaining: 0, pct: null, over: false };
  return { used, remaining: Math.max(0, limit - used), pct: (used / limit) * 100, over: used > limit };
}

export interface TokenSplit {
  input: number;
  output: number;
  /** Tokens still available this month; null when it cannot be known yet. */
  remaining: number | null;
  pct: number | null;
  /** true = remaining is converted from the remaining money at the measured price per token. */
  estimated: boolean;
}

/**
 * Tokens used against the monthly token budget. If a token limit is set it is used directly; otherwise the
 * remaining money is converted to tokens at this month's measured average cost per token (input + output mix).
 */
export function tokenSplit(input: number, output: number, spent: number, costLimit: number, tokenLimit: number): TokenSplit {
  const used = Math.max(0, input) + Math.max(0, output);
  if (tokenLimit > 0) {
    return { input, output, remaining: Math.max(0, tokenLimit - used), pct: (used / tokenLimit) * 100, estimated: false };
  }
  if (!(costLimit > 0) || used === 0 || !(spent > 0)) return { input, output, remaining: null, pct: null, estimated: true };
  const perToken = spent / used;
  const remaining = Math.max(0, Math.floor((costLimit - spent) / perToken));
  return { input, output, remaining, pct: (used / (used + remaining)) * 100, estimated: true };
}

/** 1234 -> "1.2k", 2_500_000 -> "2.5M". */
export function compactTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

/** Percent label that never shows 0 % for a non-zero share. */
export function pctLabel(pct: number | null): string {
  if (pct === null) return "—";
  if (pct > 0 && pct < 0.1) return "<0.1%";
  return pct < 10 ? `${pct.toFixed(1)}%` : `${Math.round(pct)}%`;
}
