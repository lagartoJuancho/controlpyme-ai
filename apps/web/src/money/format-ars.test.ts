import { describe, expect, it } from "vitest";
import { formatArsMinor, formatUsdMinor } from "./format-ars.js";

describe("formatArsMinor", () => {
  it("groups thousands and keeps two decimals", () => {
    expect(formatArsMinor("100000")).toBe("$ 1.000,00");
    expect(formatArsMinor("399300")).toBe("$ 3.993,00");
    expect(formatArsMinor("0")).toBe("$ 0,00");
    expect(formatArsMinor("-150")).toBe("-$ 1,50");
    expect(formatArsMinor("9223372036854775807")).toBe("$ 92.233.720.368.547.758,07");
  });

  it("does not invent a number from an unreadable amount", () => {
    expect(formatArsMinor("10.5")).toBe("Importe ilegible");
    expect(formatArsMinor("")).toBe("Importe ilegible");
    expect(formatUsdMinor("1000")).toBe("US$ 10,00");
    expect(formatUsdMinor("0")).toBe("US$ 0,00");
  });
});
