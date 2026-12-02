// Submission list display (owner request 2026-12-02): AI score · parent score · parent graded yes/no.
import { describe, it, expect } from "vitest";
import { aiCell, parentDone, type ListFacts } from "@/lib/submission-view";

const base: ListFacts = { status: "awaiting_review", ai_score: null, ai_max: null, ai_status: null, parent_score: null, parent_max: null, parent_done: false };

describe("submission list view", () => {
  it("AI graded, parent not yet: AI score shown, parent column 'not graded'", () => {
    const f = { ...base, ai_score: 6, ai_max: 10, ai_status: "pending_review" };
    expect(aiCell(f, true)).toEqual({ kind: "score", score: 6, max: 10 });
    expect(parentDone(f)).toBe(false);
  });
  it("parent graded: both scores and 'graded'", () => {
    const f = { ...base, status: "accepted", ai_score: 6, ai_max: 10, ai_status: "superseded", parent_score: 7, parent_max: 10, parent_done: true };
    expect(aiCell(f, false)).toEqual({ kind: "score", score: 6, max: 10 });
    expect(parentDone(f)).toBe(true);
  });
  it("students do not see an unreviewed AI score unless allowed (mode C)", () => {
    expect(aiCell({ ...base, ai_score: 6, ai_max: 10, ai_status: "pending_review" }, false)).toEqual({ kind: "hidden" });
    // auto-accepted (mode B) counts already, so it is visible; still not graded by the parent
    const b = { ...base, status: "accepted", ai_score: 9, ai_max: 10, ai_status: "accepted" };
    expect(aiCell(b, false)).toEqual({ kind: "score", score: 9, max: 10 });
    expect(parentDone(b)).toBe(false);
  });
  it("in-flight and empty states", () => {
    expect(aiCell({ ...base, status: "queued" }, true)).toEqual({ kind: "running" });
    expect(aiCell({ ...base, status: "grading" }, true)).toEqual({ kind: "running" });
    expect(aiCell(base, true)).toEqual({ kind: "none" });
  });
});
