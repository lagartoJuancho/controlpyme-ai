/**
 * Exact Money primitive (D-ARCH-041, D-ARCH-042, D-ARCH-334, D-ARCH-212).
 * amount_minor is int64 / bigint — never JS number as authority.
 * currency is required; no implicit default.
 */
import { assertIso4217CurrencyCode, type Iso4217CurrencyCode } from "./currency.js";

/** Canonical in-memory Money. amountMinor is always bigint. */
export type Money = {
  readonly amountMinor: bigint;
  readonly currency: Iso4217CurrencyCode;
};

/**
 * Wire / serialization shape (D-ARCH-334).
 * amount_minor is a decimal integer string to avoid JS int64 precision loss.
 * Not the final public API contract — persistence/serialization primitive only.
 */
export type MoneyWire = {
  readonly amount_minor: string;
  readonly currency: string;
};

const INT64_MIN = -(2n ** 63n);
const INT64_MAX = 2n ** 63n - 1n;

/**
 * Safe linear-time decimal integer string validator (avoids polynomial ReDoS).
 * Accepts: "-123", "0", "42", rejects: "01", "1.5", "1e3", "abc".
 */
function isDecimalIntegerString(value: string): boolean {
  if (value.length === 0) return false;
  let i = 0;
  const firstChar = value[0];
  if (firstChar === undefined) return false;
  if (firstChar === "-") {
    if (value.length === 1) return false;
    i = 1;
  }
  const startChar = value[i];
  if (startChar === undefined) return false;
  if (startChar === "0") {
    return i + 1 === value.length;
  }
  if (startChar < "1" || startChar > "9") return false;
  i++;
  while (i < value.length) {
    const char = value[i];
    if (char === undefined || char < "0" || char > "9") return false;
    i++;
  }
  return true;
}

export function isAmountMinorInInt64Range(value: bigint): boolean {
  return value >= INT64_MIN && value <= INT64_MAX;
}

/**
 * Construct Money. Rejects non-bigint amounts and missing/invalid currency.
 */
export function money(amountMinor: bigint, currency: string): Money {
  if (typeof amountMinor !== "bigint") {
    throw new Error(
      "Money.amount_minor must be bigint (D-ARCH-334); JS number is not authoritative",
    );
  }
  if (!isAmountMinorInInt64Range(amountMinor)) {
    throw new Error(`Money.amount_minor out of int64 range: ${amountMinor.toString(10)}`);
  }
  return {
    amountMinor,
    currency: assertIso4217CurrencyCode(currency),
  };
}

/**
 * Fail closed when a caller attempts to build Money without currency
 * (D-ARCH-042 — currency persisted with every material amount).
 */
export function moneyRequireCurrency(
  amountMinor: bigint,
  currency: string | null | undefined,
): Money {
  if (currency === null || currency === undefined || currency === "") {
    throw new Error("Money requires currency; no implicit default (D-ARCH-042)");
  }
  return money(amountMinor, currency);
}

/** Serialize Money for transport/persistence boundaries without float/number authority. */
export function serializeMoney(value: Money): MoneyWire {
  return {
    amount_minor: value.amountMinor.toString(10),
    currency: value.currency,
  };
}

/**
 * Parse Money from wire. amount_minor must be a string integer.
 * Rejects JS number (silent precision loss for values > Number.MAX_SAFE_INTEGER).
 */
export function parseMoney(wire: MoneyWire | { amount_minor: unknown; currency: unknown }): Money {
  if (typeof wire.amount_minor === "number") {
    throw new Error(
      "Money.amount_minor must not be a JS number (D-ARCH-334); use decimal integer string",
    );
  }
  if (typeof wire.amount_minor !== "string") {
    throw new Error("Money.amount_minor must be a decimal integer string");
  }
  if (!isDecimalIntegerString(wire.amount_minor)) {
    throw new Error(`Money.amount_minor is not a valid integer string: ${wire.amount_minor}`);
  }
  if (typeof wire.currency !== "string") {
    throw new Error("Money.currency must be a string");
  }
  return moneyRequireCurrency(BigInt(wire.amount_minor), wire.currency);
}

/**
 * Runtime guard: converting bigint → number must not be used as Money authority.
 * Throws when the value is outside Number.MAX_SAFE_INTEGER (precision would be lost).
 */
export function assertSafeNumberCoercionForbidden(amountMinor: bigint): void {
  const asNumber = Number(amountMinor);
  if (!Number.isSafeInteger(asNumber) || BigInt(asNumber) !== amountMinor) {
    throw new Error(
      `Silent bigint→number coercion would lose precision for amount_minor=${amountMinor.toString(10)}`,
    );
  }
}

/** True when amountMinor cannot be represented exactly as a JS safe integer. */
export function wouldLosePrecisionAsNumber(amountMinor: bigint): boolean {
  const asNumber = Number(amountMinor);
  return !Number.isSafeInteger(asNumber) || BigInt(asNumber) !== amountMinor;
}
