// Pure grading helpers (GRD-01/02, AI-01). No I/O here so they can be unit-tested.

export interface GradingStep {
  description: string;
  correct: boolean | null; // null = cannot be determined
  evidence?: string; // e.g. "page 1, region top" — never invented
}

export interface GradingPayload {
  extracted_answer: string | null;
  steps: GradingStep[];
  error_type: string | null;
  explanation: string | null;
  suggested_exercise: string | null;
  evidence_page: number | null;
  notes: string[];
}

export interface GradingDraft {
  score: number | null;
  maxScore: number | null;
  confidence: "low" | "medium" | "high";
  provisional: boolean;
  payload: GradingPayload;
}

/** GRD-01: a submission needs a question (typed or from the assignment) before it can be graded. */
export function needsClarification(questionText: string | null | undefined): boolean {
  return !questionText || questionText.trim().length < 3;
}

/** Normalise an answer for deterministic comparison: Vietnamese decimal comma, spaces, case, trailing units. */
export function normalizeAnswer(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.。]$/, "");
}

export function parseNumber(s: string): number | null {
  const t = normalizeAnswer(s).replace(/\s/g, "");
  const frac = /^(-?\d+)\/(\d+)$/.exec(t);
  if (frac) {
    const den = Number(frac[2]);
    return den === 0 ? null : Number(frac[1]) / den;
  }
  // Vietnamese uses "," as decimal separator and "." as thousands separator.
  let n = t;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(n)) n = n.replace(/\./g, "").replace(",", ".");
  else n = n.replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(n) ? Number(n) : null;
}

/** Deterministic check: returns true/false when both values are comparable, null otherwise. */
export function answersMatch(studentAnswer: string | null, answerKey: string | null): boolean | null {
  if (!studentAnswer || !answerKey) return null;
  const a = parseNumber(studentAnswer);
  const b = parseNumber(answerKey);
  if (a !== null && b !== null) return Math.abs(a - b) < 1e-9;
  return normalizeAnswer(studentAnswer) === normalizeAnswer(answerKey);
}

/**
 * Build a grading draft from the information we actually have. Never invents extracted text:
 * handwriting is not read by the mock grader, so without a typed answer the score stays null.
 */
export function draftFromAvailableData(input: {
  studentAnswerText: string | null;
  answerKey: string | null;
  maxScore: number;
  mode: "mock" | "deterministic";
}): GradingDraft {
  const notes: string[] = [];
  if (input.mode === "mock") notes.push("mock_synthetic");
  const answer = input.studentAnswerText?.trim() || null;
  if (!answer) {
    notes.push("handwriting_not_extracted");
    return {
      score: null,
      maxScore: input.maxScore,
      confidence: "low",
      provisional: true,
      payload: { extracted_answer: null, steps: [], error_type: null, explanation: null, suggested_exercise: null, evidence_page: null, notes },
    };
  }
  const match = answersMatch(answer, input.answerKey);
  if (match === null) {
    notes.push("no_answer_key_provisional");
    return {
      score: null,
      maxScore: input.maxScore,
      confidence: "low",
      provisional: true,
      payload: { extracted_answer: answer, steps: [{ description: "final_answer", correct: null }], error_type: null, explanation: null, suggested_exercise: null, evidence_page: null, notes },
    };
  }
  return {
    score: match ? input.maxScore : 0,
    maxScore: input.maxScore,
    confidence: "medium", // final-answer check only; reasoning steps need parent review
    provisional: false,
    payload: {
      extracted_answer: answer,
      steps: [{ description: "final_answer", correct: match }],
      error_type: match ? null : "final_answer_mismatch",
      explanation: null,
      suggested_exercise: null,
      evidence_page: null,
      notes,
    },
  };
}

export type ImportResult = { ok: true; value: { score: number | null; payload: GradingPayload } } | { ok: false; error: string };

/** AI-01 manual parent import: validate a structured JSON result. */
export function validateImport(raw: string, maxScore: number): ImportResult {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return { ok: false, error: "invalid_json" };
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return { ok: false, error: "not_object" };
  const o = obj as Record<string, unknown>;
  const score = o.score === null || o.score === undefined ? null : Number(o.score);
  if (score !== null && (!Number.isFinite(score) || score < 0 || score > maxScore)) return { ok: false, error: "score_out_of_bounds" };
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 4000) : null);
  if (o.steps !== undefined && !Array.isArray(o.steps)) return { ok: false, error: "steps_not_array" };
  const steps: GradingStep[] = [];
  for (const s of (o.steps as unknown[]) ?? []) {
    if (!s || typeof s !== "object") return { ok: false, error: "step_invalid" };
    const so = s as Record<string, unknown>;
    const d = str(so.description);
    if (!d) return { ok: false, error: "step_description_missing" };
    if (so.correct !== undefined && so.correct !== null && typeof so.correct !== "boolean") return { ok: false, error: "step_correct_invalid" };
    steps.push({ description: d, correct: (so.correct as boolean | null | undefined) ?? null, evidence: str(so.evidence) ?? undefined });
  }
  if (steps.length > 50) return { ok: false, error: "too_many_steps" };
  const page = o.evidence_page === undefined || o.evidence_page === null ? null : Number(o.evidence_page);
  if (page !== null && (!Number.isInteger(page) || page < 1)) return { ok: false, error: "evidence_page_invalid" };
  return {
    ok: true,
    value: {
      score,
      payload: {
        extracted_answer: str(o.extracted_answer),
        steps,
        error_type: str(o.error_type),
        explanation: str(o.explanation),
        suggested_exercise: str(o.suggested_exercise),
        evidence_page: page,
        notes: ["parent_import"],
      },
    },
  };
}

export function scoreWithinBounds(score: number | null, maxScore: number | null): boolean {
  if (score === null) return true;
  return maxScore !== null && Number.isFinite(score) && score >= 0 && score <= maxScore;
}
