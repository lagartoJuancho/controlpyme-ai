/**
 * Property tests for ExactRate (EP-14-003 / #38).
 * Deterministic samples — no float authority.
 */
import { describe, expect, it } from "vitest";
import { exactRate, exactRateFromUnknown, exactRatesEqual } from "./rate.js";

const RATE_SAMPLES = [
  "0",
  "0.0",
  "0.21",
  "0.2100",
  "1",
  "1.00",
  "21",
  "21.500",
  "0.000001",
  "100.000000",
  "-0.05",
  "-1.0",
] as const;

describe("ExactRate property tests", () => {
  it("exactRate preserves the supplied decimal literal", () => {
    for (const decimal of RATE_SAMPLES) {
      expect(exactRate(decimal).decimal).toBe(decimal);
      expect(exactRateFromUnknown(decimal).decimal).toBe(decimal);
    }
  });

  it("equality is scale-insensitive while literals stay exact", () => {
    expect(exactRatesEqual(exactRate("0.21"), exactRate("0.2100"))).toBe(true);
    expect(exactRatesEqual(exactRate("1"), exactRate("1.00"))).toBe(true);
    expect(exactRate("0.2100").decimal).toBe("0.2100");
    expect(exactRate("1.00").decimal).toBe("1.00");
  });

  it("rejects number authority for every sample path", () => {
    for (const decimal of RATE_SAMPLES) {
      const asNumber = Number(decimal);
      if (Number.isFinite(asNumber)) {
        expect(() => exactRateFromUnknown(asNumber)).toThrow(/must not be a JS number/i);
      }
    }
  });
});
