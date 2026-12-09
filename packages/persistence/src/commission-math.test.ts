import { describe, expect, it } from "vitest";
import { commissionMinorFromNet, parseCommissionPercent } from "./commission-math.js";

describe("seller commission percent", () => {
  it("accepts 0 to 100 with at most two decimal places", () => {
    expect(parseCommissionPercent("0")).toBe("0");
    expect(parseCommissionPercent("10")).toBe("10");
    expect(parseCommissionPercent("10.5")).toBe("10.5");
    expect(parseCommissionPercent("10.50")).toBe("10.50");
    expect(parseCommissionPercent("100")).toBe("100");
    expect(parseCommissionPercent("100.00")).toBe("100.00");
  });

  it("rejects a percent outside 0 to 100, extra decimals, or a non-decimal", () => {
    expect(() => parseCommissionPercent("-1")).toThrow(/0 to 100/i);
    expect(() => parseCommissionPercent("100.01")).toThrow(/0 to 100/i);
    expect(() => parseCommissionPercent("10.505")).toThrow(/two decimal/i);
    expect(() => parseCommissionPercent("1e1")).toThrow(/invalid decimal/i);
    expect(() => parseCommissionPercent("10,5")).toThrow(/invalid decimal/i);
  });
});

describe("commission cents", () => {
  it("rounds half up the net times the percent", () => {
    expect(commissionMinorFromNet(100_000n, "10")).toBe(10_000n);
    expect(commissionMinorFromNet(10_000n, "10.5")).toBe(1_050n);
    expect(commissionMinorFromNet(1n, "50")).toBe(1n);
    expect(commissionMinorFromNet(100n, "0.5")).toBe(1n);
    expect(commissionMinorFromNet(10_000n, "33.33")).toBe(3_333n);
    expect(commissionMinorFromNet(100n, "0")).toBe(0n);
    expect(commissionMinorFromNet(100n, "0.01")).toBe(0n);
    expect(commissionMinorFromNet(330_000n, "100")).toBe(330_000n);
  });

  it("rejects a non-positive net", () => {
    expect(() => commissionMinorFromNet(0n, "10")).toThrow(/positive/i);
    expect(() => commissionMinorFromNet(-1n, "10")).toThrow(/positive/i);
  });
});
