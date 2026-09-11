/**
 * Neutral Money / ExactRate persistence adapters (EP-14-003 / #38).
 * Convert between shared-kernel authority types and PostgreSQL bind/row shapes
 * without float/number authority. No Sale/Tax/Commission semantics.
 */
import {
  exactRateFromUnknown,
  moneyRequireCurrency,
  parseMoney,
  serializeMoney,
  type ExactRate,
  type Money,
} from "@controlpyme/shared-kernel";

/** Bind shape for amount_minor BIGINT + currency CHAR(3). amount_minor is an integer string. */
export type MoneyBind = {
  readonly amount_minor: string;
  readonly currency: string;
};

/** Serialize Money for PostgreSQL bind parameters (never JS number). */
export function moneyToBind(value: Money): MoneyBind {
  return serializeMoney(value);
}

/**
 * Reconstruct Money from a persistence row.
 * Accepts amount_minor as decimal integer string or bigint; rejects JS number.
 */
export function moneyFromRow(row: { amount_minor: unknown; currency: unknown }): Money {
  if (typeof row.amount_minor === "number") {
    throw new Error(
      "moneyFromRow: amount_minor must not be a JS number (D-ARCH-334); use string or bigint",
    );
  }
  if (typeof row.amount_minor === "bigint") {
    if (typeof row.currency !== "string") {
      throw new Error("moneyFromRow: currency must be a string");
    }
    return moneyRequireCurrency(row.amount_minor, row.currency.trim());
  }
  if (typeof row.amount_minor !== "string") {
    throw new Error("moneyFromRow: amount_minor must be a decimal integer string or bigint");
  }
  if (typeof row.currency !== "string") {
    throw new Error("moneyFromRow: currency must be a string");
  }
  return parseMoney({
    amount_minor: row.amount_minor,
    currency: row.currency.trim(),
  });
}

/** Serialize ExactRate for NUMERIC bind (decimal string; never float). */
export function exactRateToBind(value: ExactRate): string {
  return value.decimal;
}

/**
 * Reconstruct ExactRate from a NUMERIC cell.
 * node-pg / Drizzle string-mode should yield string; JS number is rejected.
 */
export function exactRateFromRow(value: unknown): ExactRate {
  return exactRateFromUnknown(value);
}
