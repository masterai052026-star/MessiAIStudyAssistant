// AI-01: donut chart data for Admin → AI Budget (owner request 2026-12-02).
import { describe, it, expect } from "vitest";
import { costSplit, tokenSplit, compactTokens, pctLabel } from "@/lib/budget-chart";

describe("budget chart data", () => {
  it("splits money into used and remaining of the monthly budget", () => {
    expect(costSplit(1, 4)).toEqual({ used: 1, remaining: 3, pct: 25, over: false });
    expect(costSplit(5, 4)).toMatchObject({ remaining: 0, over: true });
    expect(costSplit(0.5, 0).pct).toBeNull();
  });
  it("uses the token limit when one is set", () => {
    expect(tokenSplit(600, 400, 0.01, 4, 10_000)).toMatchObject({ remaining: 9_000, pct: 10, estimated: false });
  });
  it("otherwise converts remaining money to tokens at the measured price", () => {
    // 4,856 tokens cost $0.0187 -> $3.9813 left buys ~1,033,9xx tokens
    const s = tokenSplit(3731, 1125, 0.0187, 4, 0);
    expect(s.estimated).toBe(true);
    expect(s.remaining).toBe(Math.floor((4 - 0.0187) / (0.0187 / 4856)));
    expect(s.pct!).toBeCloseTo(0.4675, 2);
  });
  it("cannot estimate without usage or budget", () => {
    expect(tokenSplit(0, 0, 0, 4, 0).remaining).toBeNull();
    expect(tokenSplit(100, 10, 0.001, 0, 0).remaining).toBeNull();
  });
  it("formats compact numbers and percents", () => {
    expect(compactTokens(950)).toBe("950");
    expect(compactTokens(4856)).toBe("4.9k");
    expect(compactTokens(1_034_000)).toBe("1.0M");
    expect(pctLabel(0.05)).toBe("<0.1%");
    expect(pctLabel(0.47)).toBe("0.5%");
    expect(pctLabel(42.4)).toBe("42%");
    expect(pctLabel(null)).toBe("—");
  });
});
