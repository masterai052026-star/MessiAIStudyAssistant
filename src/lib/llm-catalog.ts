// Models the parent can choose in Admin → AI Budget (ADR-0005). Prices: Anthropic first-party list prices,
// USD per 1M tokens (cached 2026-11-03 in the Claude API reference). Pure module — unit-tested.

export interface CatalogModel {
  id: string;
  label: string;
  inputPerMTok: number;
  outputPerMTok: number;
  note: string;
}

export const CLAUDE_MODELS: CatalogModel[] = [
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", inputPerMTok: 2, outputPerMTok: 10, note: "balanced — owner default" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", inputPerMTok: 0.1, outputPerMTok: 0.5, note: "cheapest" },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", inputPerMTok: 4, outputPerMTok: 20, note: "most accurate, highest cost" },
];

export const DEFAULT_MODEL = "claude-sonnet-5-5";

export function findModel(id: string): CatalogModel | undefined {
  return CLAUDE_MODELS.find((m) => m.id === id);
}

/** Cost in USD for measured token counts. */
export function costOf(inputTokens: number, outputTokens: number, inPerMTok: number, outPerMTok: number): number {
  return (inputTokens * inPerMTok + outputTokens * outPerMTok) / 1_000_000;
}

/** Rough upper estimate of input tokens: ~1,600 tokens per page image (≈1.15 MP) + prompt overhead. */
export function estimateInputTokens(pages: number): number {
  return pages * 1600 + 1500;
}

/**
 * Worst-case cost reserved BEFORE a call (AI-02): every page at full size and the whole max_tokens budget used.
 * The reservation is replaced by the measured cost when the call returns.
 */
export function worstCaseCost(pages: number, maxOutputTokens: number, inPerMTok: number, outPerMTok: number): number {
  return costOf(estimateInputTokens(pages), maxOutputTokens, inPerMTok, outPerMTok);
}

/** Simple month-end forecast from spend so far (linear by elapsed days, UTC). */
export function forecastMonthEnd(spentSoFar: number, now = new Date()): number {
  const day = now.getUTCDate();
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  return day > 0 ? (spentSoFar / day) * daysInMonth : spentSoFar;
}
