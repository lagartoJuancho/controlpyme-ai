import { exactRate, money, wouldLosePrecisionAsNumber } from "@controlpyme/shared-kernel";
import { describe, expect, it } from "vitest";
import { exactRateFromRow, exactRateToBind, moneyFromRow, moneyToBind } from "./money-adapters.js";

describe("Money/rate persistence adapters", () => {
  it("binds Money as integer string + currency (not number)", () => {
    const unsafe = BigInt(Number.MAX_SAFE_INTEGER) + 10n;
    expect(wouldLosePrecisionAsNumber(unsafe)).toBe(true);
    const bind = moneyToBind(money(unsafe, "ARS"));
    expect(bind).toEqual({ amount_minor: unsafe.toString(10), currency: "ARS" });
    expect(typeof bind.amount_minor).toBe("string");
  });

  it("round-trips Money through bind/row adapters including int64 extremes", () => {
    const samples: readonly bigint[] = [
      0n,
      1n,
      -1n,
      -(2n ** 63n),
      2n ** 63n - 1n,
      BigInt(Number.MAX_SAFE_INTEGER) + 99n,
    ];
    for (const amount of samples) {
      const original = money(amount, "USD");
      const bind = moneyToBind(original);
      const fromString = moneyFromRow({
        amount_minor: bind.amount_minor,
        currency: bind.currency,
      });
      const fromBigint = moneyFromRow({
        amount_minor: amount,
        currency: "USD",
      });
      expect(fromString).toEqual(original);
      expect(fromBigint).toEqual(original);
      expect(typeof fromString.amountMinor).toBe("bigint");
    }
  });

  it("rejects Money row without currency and silent number authority", () => {
    expect(() => moneyFromRow({ amount_minor: "100", currency: null })).toThrow(
      /currency must be a string/i,
    );
    expect(() => moneyFromRow({ amount_minor: "100", currency: "" })).toThrow(/requires currency/i);
    expect(() =>
      moneyFromRow({ amount_minor: Number.MAX_SAFE_INTEGER + 1, currency: "ARS" }),
    ).toThrow(/must not be a JS number/i);
  });

  it("binds and restores ExactRate without float", () => {
    const rate = exactRate("0.2100");
    expect(exactRateToBind(rate)).toBe("0.2100");
    expect(exactRateFromRow("0.2100")).toEqual(rate);
    expect(() => exactRateFromRow(0.21)).toThrow(/must not be a JS number/i);
    expect(() => exactRateFromRow("1e-2")).toThrow(/invalid decimal format/i);
  });
});
