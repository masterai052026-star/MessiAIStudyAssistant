// AI result visibility modes A/B/C (owner request 2026-12-02).
import { describe, it, expect } from "vitest";
import { toVisibility, shouldAutoAccept, studentSeesPending } from "@/lib/result-visibility";

describe("result visibility", () => {
  it("defaults to parent_first (C) for unknown values", () => {
    expect(toVisibility(undefined)).toBe("parent_first");
    expect(toVisibility("nonsense")).toBe("parent_first");
    expect(toVisibility("auto_accept")).toBe("auto_accept");
  });
  it("auto-accepts only AI results with a score in mode B", () => {
    expect(shouldAutoAccept("auto_accept", "ai", 8)).toBe(true);
    expect(shouldAutoAccept("auto_accept", "ai", null)).toBe(false); // unreadable -> parent
    expect(shouldAutoAccept("auto_accept", "mock", 8)).toBe(false);
    expect(shouldAutoAccept("show_pending", "ai", 8)).toBe(false);
    expect(shouldAutoAccept("parent_first", "ai", 8)).toBe(false);
  });
  it("student sees pending drafts only in mode A", () => {
    expect(studentSeesPending("show_pending")).toBe(true);
    expect(studentSeesPending("auto_accept")).toBe(false);
    expect(studentSeesPending("parent_first")).toBe(false);
  });
});
