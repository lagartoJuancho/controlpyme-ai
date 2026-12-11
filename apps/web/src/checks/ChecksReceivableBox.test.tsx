import { describe, expect, it } from "vitest";
import { sumPortfolioChecks } from "./ChecksReceivableBox.js";

describe("portfolio checks", () => {
  it("sums only the listed face amounts, including an empty portfolio", () => {
    expect(sumPortfolioChecks([])).toBe("0");
    expect(sumPortfolioChecks([{ amountMinor: "25000" }, { amountMinor: "15000" }])).toBe("40000");
  });

  it("refuses an unreadable amount", () => {
    expect(() => sumPortfolioChecks([{ amountMinor: "25.00" }])).toThrow(/not readable/);
  });
});
