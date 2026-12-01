// AI-02 budget enforcement. Pure functions; DB access lives in ai.ts.
// Thresholds: warn at 60% and 80%, restrict at 90%, stop paid calls at 100%. No automatic top-up.

export type BudgetLevel = "ok" | "warn60" | "warn80" | "restricted90" | "stopped100" | "unlimited_free";

export interface BudgetInput {
  paid: boolean;
  limitTokens: number; // 0 = no budget configured
  limitCost: number; // 0 = no budget configured
  usedTokens: number; // settled + reserved
  usedCost: number; // settled + reserved
}

export function usageRatio(b: BudgetInput): number | null {
  const ratios: number[] = [];
  if (b.limitTokens > 0) ratios.push(b.usedTokens / b.limitTokens);
  if (b.limitCost > 0) ratios.push(b.usedCost / b.limitCost);
  return ratios.length ? Math.max(...ratios) : null;
}

export function budgetLevel(b: BudgetInput): BudgetLevel {
  const r = usageRatio(b);
  if (r === null) {
    // Paid provider without an approved budget is treated as fully stopped (fail closed).
    return b.paid ? "stopped100" : "unlimited_free";
  }
  if (r >= 1) return "stopped100";
  if (r >= 0.9) return "restricted90";
  if (r >= 0.8) return "warn80";
  if (r >= 0.6) return "warn60";
  return "ok";
}

export interface ReserveDecision {
  allowed: boolean;
  reason?: "stopped" | "restricted" | "would_exceed";
  levelAfter: BudgetLevel;
}

/**
 * Decide whether a call needing `tokens`/`cost` may reserve budget.
 * Restricted (>=90%): only parent-initiated (non-background) calls allowed.
 * A reservation that would push usage past 100% of a paid budget is refused.
 */
export function canReserve(b: BudgetInput, tokens: number, cost: number, parentInitiated: boolean): ReserveDecision {
  const now = budgetLevel(b);
  const after: BudgetInput = { ...b, usedTokens: b.usedTokens + tokens, usedCost: b.usedCost + cost };
  const levelAfter = budgetLevel(after);
  if (now === "stopped100") return { allowed: false, reason: "stopped", levelAfter };
  if (now === "restricted90" && !parentInitiated) return { allowed: false, reason: "restricted", levelAfter };
  if (b.paid && levelAfter === "stopped100" && (usageRatio(after) ?? 1) > 1) {
    return { allowed: false, reason: "would_exceed", levelAfter };
  }
  return { allowed: true, levelAfter };
}

export function currentPeriod(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
