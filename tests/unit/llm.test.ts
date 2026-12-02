// ADR-0005: model catalog & cost maths, grader request text (no personal data), learning trend.
import { describe, it, expect } from "vitest";
import { CLAUDE_MODELS, DEFAULT_MODEL, findModel, costOf, worstCaseCost, estimateInputTokens, forecastMonthEnd } from "@/lib/llm-catalog";
import { buildUserText } from "@/lib/llm-grader";
import { trendOf, toPeriod } from "@/lib/learning";

describe("catalog", () => {
  it("defaults to Sonnet 5.5 at $2/$10 per MTok", () => {
    expect(DEFAULT_MODEL).toBe("claude-sonnet-5-5");
    expect(findModel(DEFAULT_MODEL)).toMatchObject({ inputPerMTok: 2, outputPerMTok: 10 });
  });
  it("only known model ids are selectable", () => {
    expect(findModel("gpt-x")).toBeUndefined();
    expect(CLAUDE_MODELS.map((m) => m.id)).toContain("claude-haiku-5-5");
  });
  it("cost maths", () => {
    expect(costOf(1_000_000, 0, 2, 10)).toBe(2);
    expect(costOf(3700, 1500, 2, 10)).toBeCloseTo(0.0224, 4);
    expect(estimateInputTokens(2)).toBe(4700);
    expect(worstCaseCost(2, 8000, 2, 10)).toBeCloseTo((4700 * 2 + 8000 * 10) / 1e6, 8);
  });
  it("month-end forecast is linear by day", () => {
    expect(forecastMonthEnd(1, new Date(Date.UTC(2026, 11, 10)))).toBeCloseTo(3.1, 5); // 31-day month
  });
});

describe("grader prompt", () => {
  const g = {
    pages: [{ mime: "image/png" as const, data: Buffer.from("x") }, { mime: "application/pdf" as const, data: Buffer.from("y") }],
    subject: "Math", topic: "Fractions", question: "1/2 + 1/4 = ?", answerKey: "3/4", studentAnswer: null,
    criteria: [{ name: "Method", points: 6 }, { name: "Answer", points: 4 }], maxScore: 10, language: "vi" as const,
  };
  it("contains task data, bounds and language", () => {
    const t = buildUserText(g);
    for (const s of ["2 attachment(s)", "Subject: Math — Topic: Fractions", "1/2 + 1/4 = ?", "Answer key: 3/4", "- Method: 6", "between 0 and 10", "Vietnamese"]) expect(t).toContain(s);
  });
  it("marks missing key as provisional", () => expect(buildUserText({ ...g, answerKey: null })).toContain("provisional"));
  it("never includes personal fields (no name/id parameters exist)", () => {
    expect(Object.keys(g)).not.toContain("student");
    expect(buildUserText(g)).not.toMatch(/student name|user id/i);
  });
});

describe("learning", () => {
  it("trend needs at least 4 points", () => expect(trendOf([{ pct: 50 }, { pct: 60 }, { pct: 70 }])).toBeNull());
  it("trend = mean(last 3) - mean(previous 3)", () => {
    expect(trendOf([{ pct: 40 }, { pct: 50 }, { pct: 60 }, { pct: 70 }, { pct: 80 }, { pct: 90 }])).toBe(30);
  });
  it("period parsing", () => {
    expect(toPeriod("90")).toBe(90);
    expect(toPeriod("0")).toBe(0);
    expect(toPeriod("13")).toBe(30);
    expect(toPeriod(undefined)).toBe(30);
  });
});
