import { describe, expect, it } from "vitest";
import { usdMinorFromArsAtRate } from "./blue-dollar.js";

describe("blue-dollar USD snapshot", () => {
  it("divides ARS cents by the quote and rounds half up to USD cents", () => {
    expect(usdMinorFromArsAtRate(1_450_000n, "1450")).toBe(1000n);
    expect(usdMinorFromArsAtRate(1_450_000n, "1450.50")).toBe(1000n);
    expect(usdMinorFromArsAtRate(20_000n, "1000")).toBe(20n);
    expect(usdMinorFromArsAtRate(10_000n, "1450.50")).toBe(7n);
    expect(usdMinorFromArsAtRate(1n, "2")).toBe(1n);
    expect(usdMinorFromArsAtRate(5n, "2")).toBe(3n);
    expect(usdMinorFromArsAtRate(1n, "3")).toBe(0n);
    expect(usdMinorFromArsAtRate(2n, "3")).toBe(1n);
    expect(usdMinorFromArsAtRate(100n, "0.50")).toBe(200n);
  });

  it("rejects a missing, zero, negative or non-decimal quote and a non-positive amount", () => {
    expect(() => usdMinorFromArsAtRate(100n, "0")).toThrow(/greater than zero/i);
    expect(() => usdMinorFromArsAtRate(100n, "0.00")).toThrow(/greater than zero/i);
    expect(() => usdMinorFromArsAtRate(100n, "-1450")).toThrow(/greater than zero/i);
    expect(() => usdMinorFromArsAtRate(100n, "1e3")).toThrow(/invalid decimal/i);
    expect(() => usdMinorFromArsAtRate(0n, "1450")).toThrow(/positive/i);
    expect(() => usdMinorFromArsAtRate(-1n, "1450")).toThrow(/positive/i);
  });
});
