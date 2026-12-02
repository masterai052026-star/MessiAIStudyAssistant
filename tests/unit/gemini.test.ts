// ADR-0004 student self-check with a Gemini skill: skill names, prompt content (no answer key leak), reply parsing.
import { describe, it, expect } from "vitest";
import { isValidSkillName, pickSkill, toTrigger, buildSelfCheckPrompt, extractJsonObject, stepSummary, GEMINI_APP_URL } from "@/lib/gemini";
import { validateImport } from "@/lib/grading-core";

describe("skill names", () => {
  it.each([
    ["cham-bai-lop5", true],
    ["Chấm bài Toán", true],
    ["grader_v2.1", true],
    ["", false],
    ["  ", false],
    ["-leading-dash", false],
    ["has/slash", false],
    ["<script>", false],
    ["x".repeat(61), false],
  ])("%s -> %s", (n, ok) => expect(isValidSkillName(n)).toBe(ok));
  it("subject skill wins, else default, invalid ignored", () => {
    expect(pickSkill("chung", "toan")).toBe("toan");
    expect(pickSkill("chung", "")).toBe("chung");
    expect(pickSkill("bad/name", "")).toBeNull();
  });
  it("trigger defaults to /", () => {
    expect(toTrigger("@")).toBe("@");
    expect(toTrigger("anything")).toBe("/");
  });
  it("opens the Gemini app (skills have no own URL)", () => expect(GEMINI_APP_URL).toBe("https://gemini.google.com/app"));
});

describe("buildSelfCheckPrompt", () => {
  const base = {
    skill: "cham-bai-lop5", trigger: "/" as const, subject: "Math", topic: "Fractions", question: "1/2 + 1/4 = ?",
    answerKey: null, studentAnswer: "3/4", criteria: [{ name: "Method", points: 6 }, { name: "Answer", points: 4 }],
    maxScore: 10, pageCount: 2, language: "vi" as const,
  };
  it("starts with the skill call and contains question, rubric, bounds, JSON block", () => {
    const p = buildSelfCheckPrompt(base);
    expect(p.split("\n")[0]).toBe("/cham-bai-lop5");
    for (const s of ["1/2 + 1/4 = ?", "My final answer: 3/4", "- Method: 6", "between 0 and 10", "2 photo(s)", "```json", "Vietnamese"]) expect(p).toContain(s);
  });
  it("hint-first: asks not to give the full solution", () => expect(buildSelfCheckPrompt(base)).toContain("Do NOT give me the full solution"));
  it("never contains an answer key line when none is passed", () => expect(buildSelfCheckPrompt(base)).not.toContain("Answer key"));
  it("works without a skill (plain Gemini)", () => expect(buildSelfCheckPrompt({ ...base, skill: null }).startsWith("Please check")).toBe(true));
});

describe("reply parsing", () => {
  const reply = 'Em làm tốt lắm! Bước quy đồng đúng {chú ý trình bày}.\n```json\n{"score": 8, "steps": [{"description": "Quy đồng", "correct": true}, {"description": "Rút gọn", "correct": false}, {"description": "Ghi đơn vị", "correct": null}]}\n```\nCố lên nhé!';
  it("prefers the ```json block even with braces in the prose", () => {
    const v = validateImport(extractJsonObject(reply), 10);
    expect(v.ok && v.value.score).toBe(8);
  });
  it("falls back to the outermost object", () => expect(extractJsonObject('xx {"score": 1} yy')).toBe('{"score": 1}'));
  it("rejects out-of-bound scores", () => {
    expect(validateImport(extractJsonObject('```json\n{"score": 12}\n```'), 10)).toEqual({ ok: false, error: "score_out_of_bounds" });
  });
  it("counts right / wrong / unclear steps", () => {
    const v = validateImport(extractJsonObject(reply), 10);
    expect(v.ok && stepSummary(v.value.payload.steps)).toEqual({ right: 1, wrong: 1, unknown: 1 });
  });
});
