/**
 * Neutral Money / rate column helpers for Drizzle schemas (D-ARCH-041/042/334/335).
 * No Sale/Tax/Commission semantics — physical types only.
 */
import { bigint, char, numeric } from "drizzle-orm/pg-core";

/** Physical BIGINT amount_minor with backend bigint (never JS number mode). */
export function amountMinorColumn(name = "amount_minor") {
  return bigint(name, { mode: "bigint" }).notNull();
}

/**
 * ISO-4217 alphabetic currency stored with the material amount (D-ARCH-042).
 * NOT NULL, no DEFAULT — callers must supply currency explicitly.
 */
export function currencyColumn(name = "currency") {
  return char(name, { length: 3 }).notNull();
}

/**
 * Exact rate / IVA / percentage / ratio as unconstrained NUMERIC (D-ARCH-335).
 * mode: "string" — float/double must not be the authority.
 */
export function exactRateColumn(name = "rate") {
  return numeric(name, { mode: "string" }).notNull();
}
