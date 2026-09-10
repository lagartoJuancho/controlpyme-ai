/**
 * Property tests for Money (EP-14-003 / #38).
 * Uses deterministic exhaustive generators — no float authority.
 */
import { describe, expect, it } from "vitest";
import { money, parseMoney, serializeMoney, wouldLosePrecisionAsNumber } from "./money.js";

const CURRENCIES = ["ARS", "USD", "EUR", "BRL", "UYU"] as const;

function* int64Samples(): Generator<bigint> {
  yield 0n;
  yield 1n;
  yield -1n;
  yield 100n;
  yield -100n;
  yield BigInt(Number.MAX_SAFE_INTEGER);
  yield -BigInt(Number.MAX_SAFE_INTEGER);
  yield BigInt(Number.MAX_SAFE_INTEGER) + 1n;
  yield BigInt(Number.MAX_SAFE_INTEGER) + 999_999n;
  yield -(BigInt(Number.MAX_SAFE_INTEGER) + 999_999n);
  yield -(2n ** 63n);
  yield 2n ** 63n - 1n;
  // Deterministic spread across int64
  for (let i = 0; i < 64; i += 1) {
    const bit = 1n << BigInt(i);
    if (bit < 2n ** 63n) {
      yield bit;
      yield -bit;
    }
  }
}

describe("Money property tests", () => {
  it("serialize/parse is identity for int64 × currency samples", () => {
    for (const amount of int64Samples()) {
      for (const currency of CURRENCIES) {
        const original = money(amount, currency);
        const restored = parseMoney(serializeMoney(original));
        expect(restored).toEqual(original);
        expect(typeof restored.amountMinor).toBe("bigint");
        expect(typeof serializeMoney(original).amount_minor).toBe("string");
      }
    }
  });

  it("values above MAX_SAFE_INTEGER never round-trip via Number", () => {
    // 2^53+1 is not exactly representable as IEEE-754; Number collapses it.
    const above = BigInt(Number.MAX_SAFE_INTEGER) + 2n;
    expect(wouldLosePrecisionAsNumber(above)).toBe(true);
    const viaNumber = BigInt(Number(above));
    expect(viaNumber).not.toBe(above);
    expect(parseMoney(serializeMoney(money(above, "ARS"))).amountMinor).toBe(above);
  });
});
