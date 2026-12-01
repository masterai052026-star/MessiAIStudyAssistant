// AI-02: thresholds 60/80 warn, 90 restrict, 100 stop; reservation before calls; no paid call without budget.
import { describe, it, expect } from "vitest";
import { budgetLevel, canReserve, currentPeriod } from "@/lib/quota";

const b = (used: number, limit = 1000, paid = true) => ({ paid, limitTokens: limit, limitCost: 0, usedTokens: used, usedCost: 0 });

describe("budgetLevel", () => {
  it.each([
    [0, "ok"], [599, "ok"], [600, "warn60"], [799, "warn60"], [800, "warn80"],
    [899, "warn80"], [900, "restricted90"], [999, "restricted90"], [1000, "stopped100"], [1500, "stopped100"],
  ])("%i/1000 tokens -> %s", (used, level) => expect(budgetLevel(b(used))).toBe(level));

  it("paid provider without any budget fails closed", () => {
    expect(budgetLevel({ paid: true, limitTokens: 0, limitCost: 0, usedTokens: 0, usedCost: 0 })).toBe("stopped100");
  });
  it("free provider without budget is unlimited", () => {
    expect(budgetLevel({ paid: false, limitTokens: 0, limitCost: 0, usedTokens: 5, usedCost: 0 })).toBe("unlimited_free");
  });
  it("uses the higher of token and cost ratios", () => {
    expect(budgetLevel({ paid: true, limitTokens: 1000, limitCost: 10, usedTokens: 100, usedCost: 9.5 })).toBe("restricted90");
  });
});

describe("canReserve", () => {
  it("allows under budget", () => expect(canReserve(b(100), 100, 0, false).allowed).toBe(true));
  it("blocks background calls at >=90%", () => {
    expect(canReserve(b(900), 10, 0, false)).toMatchObject({ allowed: false, reason: "restricted" });
    expect(canReserve(b(900), 10, 0, true).allowed).toBe(true);
  });
  it("blocks everything at 100%", () => expect(canReserve(b(1000), 1, 0, true)).toMatchObject({ allowed: false, reason: "stopped" }));
  it("refuses a paid reservation that would exceed the budget", () => {
    expect(canReserve(b(950), 100, 0, true)).toMatchObject({ allowed: false, reason: "would_exceed" });
  });
  it("allows a reservation that lands exactly on 100%", () => expect(canReserve(b(950), 50, 0, true).allowed).toBe(true));
});

it("currentPeriod is YYYY-MM (UTC)", () => {
  expect(currentPeriod(new Date(Date.UTC(2026, 11, 1)))).toBe("2026-12");
});
