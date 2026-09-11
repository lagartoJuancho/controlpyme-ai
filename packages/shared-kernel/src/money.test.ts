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
import { exactRate, exactRateFromUnknown, exactRatesEqual, isExactDecimalString } from "./rate.js";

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

  it("rejects non-bigint amount_minor construction", () => {
    expect(() => money(123 as any, "USD")).toThrow(/must be bigint/i);
    expect(() => money("123" as any, "USD")).toThrow(/must be bigint/i);
    expect(() => money(null as any, "USD")).toThrow(/must be bigint/i);
  });

  it("rejects amount_minor outside int64 range", () => {
    const tooLarge = 2n ** 63n;
    const tooSmall = -(2n ** 63n) - 1n;
    expect(() => money(tooLarge, "USD")).toThrow(/out of int64 range/i);
    expect(() => money(tooSmall, "USD")).toThrow(/out of int64 range/i);
  });

  it("validates wire amount_minor type strictly", () => {
    expect(() => parseMoney({ amount_minor: null as any, currency: "USD" })).toThrow(
      /must be a decimal integer string/i,
    );
    expect(() => parseMoney({ amount_minor: undefined as any, currency: "USD" })).toThrow(
      /must be a decimal integer string/i,
    );
    expect(() => parseMoney({ amount_minor: 123n as any, currency: "USD" })).toThrow(
      /must be a decimal integer string/i,
    );
  });

  it("validates wire currency type", () => {
    expect(() => parseMoney({ amount_minor: "100", currency: null as any })).toThrow(
      /must be a string/i,
    );
    expect(() => parseMoney({ amount_minor: "100", currency: 123 as any })).toThrow(
      /must be a string/i,
    );
  });

  it("rejects malformed decimal integer strings (ReDoS-safe validation)", () => {
    const invalid = ["", "abc", "1.0", "-", "1e3", "0x10", " 1", "1 ", "01234", "-0123"];
    for (const value of invalid) {
      expect(() => parseMoney({ amount_minor: value, currency: "USD" })).toThrow(
        /not a valid integer string/i,
      );
    }
  });

  it("accepts valid positive, negative, and zero decimal integer strings", () => {
    const valid = ["0", "1", "-1", "123", "-456", "9007199254740991"];
    for (const value of valid) {
      const m = parseMoney({ amount_minor: value, currency: "USD" });
      expect(m.amountMinor).toBe(BigInt(value));
    }
  });

  it("safe number coercion guard passes for safe integers", () => {
    expect(() => assertSafeNumberCoercionForbidden(0n)).not.toThrow();
    expect(() => assertSafeNumberCoercionForbidden(42n)).not.toThrow();
    expect(() => assertSafeNumberCoercionForbidden(-999n)).not.toThrow();
    expect(() => assertSafeNumberCoercionForbidden(BigInt(Number.MAX_SAFE_INTEGER))).not.toThrow();
  });

  it("wouldLosePrecisionAsNumber detects unsafe values correctly", () => {
    expect(wouldLosePrecisionAsNumber(0n)).toBe(false);
    expect(wouldLosePrecisionAsNumber(42n)).toBe(false);
    expect(wouldLosePrecisionAsNumber(BigInt(Number.MAX_SAFE_INTEGER))).toBe(false);
    expect(wouldLosePrecisionAsNumber(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toBe(true);
    expect(wouldLosePrecisionAsNumber(BigInt(Number.MIN_SAFE_INTEGER) - 1n)).toBe(true);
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

  it("rejects non-string types for exactRate", () => {
    expect(() => exactRate(0.21 as any)).toThrow(/must be a decimal string/i);
    expect(() => exactRate(null as any)).toThrow(/must be a decimal string/i);
    expect(() => exactRate(undefined as any)).toThrow(/must be a decimal string/i);
    expect(() => exactRate(123 as any)).toThrow(/must be a decimal string/i);
  });

  it("rejects non-string types for exactRateFromUnknown", () => {
    expect(() => exactRateFromUnknown(null)).toThrow(/must be a decimal string/i);
    expect(() => exactRateFromUnknown(undefined)).toThrow(/must be a decimal string/i);
    expect(() => exactRateFromUnknown([])).toThrow(/must be a decimal string/i);
  });

  it("accepts integer decimal strings without fraction", () => {
    expect(exactRate("0").decimal).toBe("0");
    expect(exactRate("1").decimal).toBe("1");
    expect(exactRate("123").decimal).toBe("123");
    expect(exactRate("-42").decimal).toBe("-42");
  });

  it("accepts decimal strings with fraction", () => {
    expect(exactRate("0.5").decimal).toBe("0.5");
    expect(exactRate("1.25").decimal).toBe("1.25");
    expect(exactRate("-3.14159").decimal).toBe("-3.14159");
  });

  it("rejects malformed decimal strings (ReDoS-safe validation)", () => {
    const invalid = [
      "",
      "-",
      ".",
      ".5",
      "1.",
      "01",
      "01.5",
      "-01",
      "1e3",
      "1E3",
      "1.2.3",
      "abc",
      "1a",
      " 1",
      "1 ",
      "1,000",
    ];
    for (const value of invalid) {
      expect(() => exactRate(value)).toThrow(/invalid decimal format/i);
    }
  });

  it("normalizes and compares rates with different scales", () => {
    expect(exactRatesEqual(exactRate("1"), exactRate("1.0"))).toBe(true);
    expect(exactRatesEqual(exactRate("1.0"), exactRate("1.00"))).toBe(true);
    expect(exactRatesEqual(exactRate("0.200"), exactRate("0.2"))).toBe(true);
    expect(exactRatesEqual(exactRate("-1.0"), exactRate("-1.00"))).toBe(true);
  });

  it("treats zero consistently across representations", () => {
    expect(exactRatesEqual(exactRate("0"), exactRate("0.0"))).toBe(true);
    expect(exactRatesEqual(exactRate("0.00"), exactRate("0"))).toBe(true);
    expect(exactRatesEqual(exactRate("-0"), exactRate("0"))).toBe(true);
    expect(exactRatesEqual(exactRate("-0.0"), exactRate("0.0"))).toBe(true);
  });

  it("distinguishes different rate values", () => {
    expect(exactRatesEqual(exactRate("0.21"), exactRate("0.22"))).toBe(false);
    expect(exactRatesEqual(exactRate("1"), exactRate("2"))).toBe(false);
    expect(exactRatesEqual(exactRate("-1"), exactRate("1"))).toBe(false);
    expect(exactRatesEqual(exactRate("0.1"), exactRate("0.10001"))).toBe(false);
  });

  it("isExactDecimalString validates format without throwing", () => {
    expect(isExactDecimalString("0")).toBe(true);
    expect(isExactDecimalString("123")).toBe(true);
    expect(isExactDecimalString("-45")).toBe(true);
    expect(isExactDecimalString("0.5")).toBe(true);
    expect(isExactDecimalString("12.34")).toBe(true);
    expect(isExactDecimalString("-0.99")).toBe(true);

    expect(isExactDecimalString("")).toBe(false);
    expect(isExactDecimalString("01")).toBe(false);
    expect(isExactDecimalString(".5")).toBe(false);
    expect(isExactDecimalString("1.")).toBe(false);
    expect(isExactDecimalString("1e3")).toBe(false);
    expect(isExactDecimalString("abc")).toBe(false);
  });
});

describe("ISO-4217 Currency validation", () => {
  it("accepts valid three-letter uppercase codes", () => {
    expect(isIso4217CurrencyCode("USD")).toBe(true);
    expect(isIso4217CurrencyCode("EUR")).toBe(true);
    expect(isIso4217CurrencyCode("ARS")).toBe(true);
    expect(isIso4217CurrencyCode("GBP")).toBe(true);
  });

  it("rejects lowercase and mixed-case codes", () => {
    expect(isIso4217CurrencyCode("usd")).toBe(false);
    expect(isIso4217CurrencyCode("Usd")).toBe(false);
    expect(isIso4217CurrencyCode("uSD")).toBe(false);
  });

  it("rejects codes with wrong length", () => {
    expect(isIso4217CurrencyCode("US")).toBe(false);
    expect(isIso4217CurrencyCode("USDA")).toBe(false);
    expect(isIso4217CurrencyCode("U")).toBe(false);
    expect(isIso4217CurrencyCode("")).toBe(false);
  });

  it("rejects numeric or mixed codes", () => {
    expect(isIso4217CurrencyCode("123")).toBe(false);
    expect(isIso4217CurrencyCode("U1D")).toBe(false);
  });

  it("assertIso4217CurrencyCode throws for invalid codes", () => {
    expect(() => assertIso4217CurrencyCode("usd")).toThrow(/ISO-4217/i);
    expect(() => assertIso4217CurrencyCode("US")).toThrow(/ISO-4217/i);
    expect(() => assertIso4217CurrencyCode("123")).toThrow(/ISO-4217/i);
    expect(() => assertIso4217CurrencyCode("")).toThrow(/ISO-4217/i);
  });

  it("assertIso4217CurrencyCode returns branded type for valid codes", () => {
    const code = assertIso4217CurrencyCode("USD");
    expect(code).toBe("USD");
    expect(typeof code).toBe("string");
  });
});

describe("ExactRate normalization - adversarial zero paths", () => {
  it("handles long leading zero sequences in whole part without ReDoS", () => {
    const longLeadingZeros = "0".repeat(10000) + "123.45";
    const rate = exactRate(longLeadingZeros);
    const normalized = exactRate("123.45");
    expect(exactRatesEqual(rate, normalized)).toBe(true);
  });

  it("handles long trailing zero sequences in fraction part without ReDoS", () => {
    const longTrailingZeros = "123.45" + "0".repeat(10000);
    const rate = exactRate(longTrailingZeros);
    const normalized = exactRate("123.45");
    expect(exactRatesEqual(rate, normalized)).toBe(true);
  });

  it("handles all-zero whole part with long zero string", () => {
    const allZeros = "0".repeat(10000);
    const rate = exactRate(allZeros);
    const zeroRate = exactRate("0");
    expect(exactRatesEqual(rate, zeroRate)).toBe(true);
  });

  it("handles all-zero fraction with long zero string", () => {
    const longZeroFraction = "1." + "0".repeat(10000);
    const rate = exactRate(longZeroFraction);
    const oneRate = exactRate("1");
    expect(exactRatesEqual(rate, oneRate)).toBe(true);
  });

  it("handles combined leading and trailing zeros with long sequences", () => {
    const complex = "0".repeat(5000) + "42." + "0".repeat(5000);
    const rate = exactRate(complex);
    const simple = exactRate("42");
    expect(exactRatesEqual(rate, simple)).toBe(true);
  });

  it("preserves exact equality semantics across representations", () => {
    expect(exactRatesEqual(exactRate("1"), exactRate("1.0"))).toBe(true);
    expect(exactRatesEqual(exactRate("1.0"), exactRate("1.00"))).toBe(true);
    expect(exactRatesEqual(exactRate("1"), exactRate("1.00"))).toBe(true);
    expect(exactRatesEqual(exactRate("-0"), exactRate("0"))).toBe(true);
    expect(exactRatesEqual(exactRate("-0.0"), exactRate("0"))).toBe(true);
  });
});
