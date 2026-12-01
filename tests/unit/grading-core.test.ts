// GRD-01/02, AI-01: no invented text/score, bounds, deterministic checks, import validation.
import { describe, it, expect } from "vitest";
import { needsClarification, parseNumber, answersMatch, draftFromAvailableData, validateImport, scoreWithinBounds } from "@/lib/grading-core";

describe("needsClarification (GRD-01)", () => {
  it("requires a question", () => {
    expect(needsClarification(null)).toBe(true);
    expect(needsClarification("  ")).toBe(true);
    expect(needsClarification("12 + 7 = ?")).toBe(false);
  });
});

describe("parseNumber / answersMatch", () => {
  it.each([
    ["3,5", 3.5], ["3.5", 3.5], ["1.234,5", 1234.5], ["1/4", 0.25], ["-2", -2], ["  42 ", 42], ["abc", null], ["1/0", null],
  ])("parseNumber(%s) = %s", (s, n) => expect(parseNumber(s)).toBe(n));
  it("compares numbers across formats", () => {
    expect(answersMatch("0,5", "1/2")).toBe(true);
    expect(answersMatch("0,6", "1/2")).toBe(false);
  });
  it("compares text case/space-insensitively", () => expect(answersMatch("  Hà  Nội ", "hà nội")).toBe(true));
  it("returns null when not comparable", () => {
    expect(answersMatch(null, "1")).toBeNull();
    expect(answersMatch("1", null)).toBeNull();
  });
});

describe("draftFromAvailableData", () => {
  it("never invents a score when no answer was extracted", () => {
    const d = draftFromAvailableData({ studentAnswerText: null, answerKey: "5", maxScore: 10, mode: "mock" });
    expect(d.score).toBeNull();
    expect(d.payload.extracted_answer).toBeNull();
    expect(d.payload.notes).toContain("handwriting_not_extracted");
    expect(d.payload.notes).toContain("mock_synthetic");
    expect(d.provisional).toBe(true);
  });
  it("is provisional without an answer key", () => {
    const d = draftFromAvailableData({ studentAnswerText: "5", answerKey: null, maxScore: 10, mode: "mock" });
    expect(d.score).toBeNull();
    expect(d.provisional).toBe(true);
    expect(d.payload.notes).toContain("no_answer_key_provisional");
  });
  it("scores within rubric bounds when comparable", () => {
    const right = draftFromAvailableData({ studentAnswerText: "5", answerKey: "5,0", maxScore: 8, mode: "mock" });
    const wrong = draftFromAvailableData({ studentAnswerText: "6", answerKey: "5", maxScore: 8, mode: "mock" });
    expect(right.score).toBe(8);
    expect(wrong.score).toBe(0);
    expect(wrong.payload.error_type).toBe("final_answer_mismatch");
    expect(scoreWithinBounds(right.score, right.maxScore)).toBe(true);
  });
});

describe("validateImport (manual parent import)", () => {
  it("accepts a valid payload", () => {
    const r = validateImport(JSON.stringify({ score: 7, steps: [{ description: "Đặt tính", correct: true }], evidence_page: 1 }), 10);
    expect(r.ok).toBe(true);
  });
  it.each([
    ["not json", "invalid_json"],
    ["[]", "not_object"],
    [JSON.stringify({ score: 11 }), "score_out_of_bounds"],
    [JSON.stringify({ score: -1 }), "score_out_of_bounds"],
    [JSON.stringify({ steps: {} }), "steps_not_array"],
    [JSON.stringify({ steps: [{}] }), "step_description_missing"],
    [JSON.stringify({ steps: [{ description: "x", correct: "yes" }] }), "step_correct_invalid"],
    [JSON.stringify({ evidence_page: 0 }), "evidence_page_invalid"],
  ])("rejects %s", (raw, error) => expect(validateImport(raw, 10)).toEqual({ ok: false, error }));
  it("keeps HTML as plain text (rendered escaped, never as markup)", () => {
    const r = validateImport(JSON.stringify({ score: 1, explanation: "<script>x</script>" }), 10);
    expect(r.ok && r.value.payload.explanation).toBe("<script>x</script>");
  });
});
