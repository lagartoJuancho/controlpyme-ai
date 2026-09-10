import { describe, expect, it } from "vitest";
import { assertIso4217CurrencyCode, isIso4217CurrencyCode } from "./currency.js";
import {
  assertSafeNumberCoercionForbidden,
  money,
  moneyRequireCurrency,
  parseMoney,
  serializeMoney,
  wouldLosePrecisionAsNumber,
  type Money,
} from "./money.js";
import { exactRate, exactRateFromUnknown, exactRatesEqual } from "./rate.js";

describe("Money primitive (D-ARCH-041 / 042 / 334)", () => {
  it("stores amount_minor as bigint with required ISO-4217 currency", () => {
    const value = money(399_300_00n, "ARS");
    expect(value.amountMinor).toBe(399_300_00n);
    expect(typeof value.amountMinor).toBe("bigint");
    expect(value.currency).toBe("ARS");
  });

  it("rejects Money without currency (no implicit default)", () => {
    expect(() => moneyRequireCurrency(100n, null)).toThrow(/requires currency/i);
    expect(() => moneyRequireCurrency(100n, undefined)).toThrow(/requires currency/i);
    expect(() => moneyRequireCurrency(100n, "")).toThrow(/requires currency/i);
  });

  it("rejects invalid currency codes", () => {
    expect(isIso4217CurrencyCode("ars")).toBe(false);
    expect(isIso4217CurrencyCode("AR")).toBe(false);
    expect(() => assertIso4217CurrencyCode("usd")).toThrow(/ISO-4217/);
    expect(() => money(1n, "US")).toThrow(/ISO-4217/);
  });

  it("serializes amount_minor as string (not number)", () => {
    const wire = serializeMoney(money(39_930_000n, "ARS"));
    expect(wire).toEqual({ amount_minor: "39930000", currency: "ARS" });
    expect(typeof wire.amount_minor).toBe("string");
  });

  it("round-trips wire serialization for values beyond Number.MAX_SAFE_INTEGER", () => {
    const unsafe = BigInt(Number.MAX_SAFE_INTEGER) + 10n;
    expect(wouldLosePrecisionAsNumber(unsafe)).toBe(true);
    expect(() => assertSafeNumberCoercionForbidden(unsafe)).toThrow(/lose precision/i);

    const original = money(unsafe, "USD");
    const restored = parseMoney(serializeMoney(original));
    expect(restored.amountMinor).toBe(unsafe);
    expect(restored.currency).toBe("USD");
  });

  it("rejects silent number authority for amount_minor", () => {
    expect(() =>
      parseMoney({ amount_minor: Number.MAX_SAFE_INTEGER + 1, currency: "ARS" }),
    ).toThrow(/must not be a JS number/i);
  });

  it("rejects non-integer amount_minor strings", () => {
    expect(() => parseMoney({ amount_minor: "1.5", currency: "ARS" })).toThrow(/integer string/i);
    expect(() => parseMoney({ amount_minor: "01", currency: "ARS" })).toThrow(/integer string/i);
  });

  it("accepts int64 extremes, zero, and negatives", () => {
    const cases: readonly bigint[] = [0n, 1n, -1n, -(2n ** 63n), 2n ** 63n - 1n];
    for (const amount of cases) {
      const restored = parseMoney(serializeMoney(money(amount, "EUR")));
      expect(restored.amountMinor).toBe(amount);
    }
  });

  it("types amountMinor as bigint (architecture/type guard)", () => {
    type AssertExact<T, U> = [T] extends [U] ? ([U] extends [T] ? true : false) : false;
    const amountIsBigint: AssertExact<Money["amountMinor"], bigint> = true;
    const amountIsNotNumber: AssertExact<Money["amountMinor"], number> = false;
    expect(amountIsBigint).toBe(true);
    expect(amountIsNotNumber).toBe(false);
    expect(typeof money(0n, "ARS").amountMinor).toBe("bigint");
  });
});

describe("ExactRate primitive (D-ARCH-043 / 335)", () => {
  it("accepts exact decimal strings and preserves literal scale", () => {
    expect(exactRate("0.2100").decimal).toBe("0.2100");
    expect(exactRate("21").decimal).toBe("21");
    expect(exactRate("-0.05").decimal).toBe("-0.05");
  });

  it("rejects float/number authority and invalid formats", () => {
    expect(() => exactRateFromUnknown(0.21)).toThrow(/must not be a JS number/i);
    expect(() => exactRate("1e-2")).toThrow(/invalid decimal format/i);
    expect(() => exactRate("01.2")).toThrow(/invalid decimal format/i);
    expect(() => exactRate("")).toThrow(/invalid decimal format/i);
  });

  it("compares exact rates without float", () => {
    expect(exactRatesEqual(exactRate("1.0"), exactRate("1.00"))).toBe(true);
    expect(exactRatesEqual(exactRate("0.21"), exactRate("0.210"))).toBe(true);
    expect(exactRatesEqual(exactRate("0.21"), exactRate("0.22"))).toBe(false);
  });
});
