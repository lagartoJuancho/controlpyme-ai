/**
 * ISO-4217 alphabetic currency code (D-ARCH-041 / D-ARCH-042).
 * Format validation only — no FX, no implicit base-currency default.
 */

const ISO_4217_ALPHA_RE = /^[A-Z]{3}$/;

export type Iso4217CurrencyCode = string & {
  readonly __brand: "Iso4217CurrencyCode";
};

export function isIso4217CurrencyCode(value: string): value is Iso4217CurrencyCode {
  return ISO_4217_ALPHA_RE.test(value);
}

/**
 * Asserts an ISO-4217 alphabetic code. Does not invent a workspace default currency.
 */
export function assertIso4217CurrencyCode(value: string): Iso4217CurrencyCode {
  if (!isIso4217CurrencyCode(value)) {
    throw new Error(`Expected ISO-4217 alphabetic currency code, received: ${value}`);
  }
  return value;
}
