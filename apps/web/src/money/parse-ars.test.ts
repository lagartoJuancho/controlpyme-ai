import { describe, expect, it } from "vitest";
import { parseArsToMinor } from "./parse-ars.js";

describe("parseArsToMinor", () => {
  it("reads Argentine pesos as minor units", () => {
    expect(parseArsToMinor("1.000,50")).toBe("100050");
    expect(parseArsToMinor("1000,50")).toBe("100050");
    expect(parseArsToMinor("1.000")).toBe("100000");
    expect(parseArsToMinor("0,50")).toBe("50");
  });

  it("rejects an empty, zero or foreign amount", () => {
    expect(parseArsToMinor("")).toBeUndefined();
    expect(parseArsToMinor("0")).toBeUndefined();
    expect(parseArsToMinor("0,00")).toBeUndefined();
    expect(parseArsToMinor("0", { allowZero: true })).toBe("0");
    expect(parseArsToMinor("0,00", { allowZero: true })).toBe("0");
    expect(parseArsToMinor("1.000.50")).toBeUndefined();
    expect(parseArsToMinor("10,5")).toBeUndefined();
  });
});
