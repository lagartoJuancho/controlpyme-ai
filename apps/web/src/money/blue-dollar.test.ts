import { describe, expect, it } from "vitest";
import { usdMinorFromArsAtRate } from "./blue-dollar.js";

describe("withdrawal USD preview", () => {
  it("uses the same half-up cents as the stored snapshot", () => {
    expect(usdMinorFromArsAtRate(1_450_000n, "1450")).toBe(1000n);
    expect(usdMinorFromArsAtRate(1_450_000n, "1450.50")).toBe(1000n);
    expect(usdMinorFromArsAtRate(10_000n, "1450.50")).toBe(7n);
    expect(usdMinorFromArsAtRate(1n, "2")).toBe(1n);
    expect(usdMinorFromArsAtRate(5n, "2")).toBe(3n);
    expect(usdMinorFromArsAtRate(1n, "3")).toBe(0n);
  });
});
