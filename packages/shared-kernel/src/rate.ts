/**
 * Exact rate / IVA / percentage / ratio primitive (D-ARCH-043, D-ARCH-335).
 * Authoritative form is an exact decimal string — never float/double.
 * No tax/commission business rounding rules here.
 */

/**
 * Canonical exact decimal literal (no exponent, no float).
 * Scale is whatever the caller supplies; persistence uses NUMERIC without inventing
 * product-specific (p,s) — round-trip preserves the exact value.
 */
export type ExactRate = {
  readonly decimal: string;
};

/** Finite decimal without scientific notation or leading zeros (except 0.xxx / -0.xxx). */
const EXACT_DECIMAL_RE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;

export function isExactDecimalString(value: string): boolean {
  return EXACT_DECIMAL_RE.test(value);
}

/**
 * Construct ExactRate from a decimal string. Rejects invalid format and scale loss
 * via float/number authority.
 */
export function exactRate(decimal: string): ExactRate {
  if (typeof decimal !== "string") {
    throw new Error(
      "ExactRate must be a decimal string (D-ARCH-335); number/float is not authoritative",
    );
  }
  if (!isExactDecimalString(decimal)) {
    throw new Error(`ExactRate has invalid decimal format: ${decimal}`);
  }
  return { decimal };
}

/**
 * Reject floating-point / JS number as rate authority (D-ARCH-043 / D-ARCH-335).
 */
export function exactRateFromUnknown(value: unknown): ExactRate {
  if (typeof value === "number") {
    throw new Error(
      "ExactRate must not be a JS number/float (D-ARCH-043); use an exact decimal string",
    );
  }
  if (typeof value !== "string") {
    throw new Error("ExactRate must be a decimal string");
  }
  return exactRate(value);
}

/**
 * Compare two exact decimal strings for numeric equality without float.
 * "1.0" and "1.00" and "1" are equal; format/scale of each literal is still retained on the value.
 */
export function exactRatesEqual(a: ExactRate, b: ExactRate): boolean {
  return normalizeExactDecimal(a.decimal) === normalizeExactDecimal(b.decimal);
}

function normalizeExactDecimal(decimal: string): string {
  const negative = decimal.startsWith("-");
  const raw = negative ? decimal.slice(1) : decimal;
  const [wholePart = "0", fractionPart = ""] = raw.split(".");
  const whole = wholePart.replace(/^0+(?=\d)/, "") || "0";
  const fraction = fractionPart.replace(/0+$/, "");
  const body = fraction.length > 0 ? `${whole}.${fraction}` : whole;
  if (body === "0") {
    return "0";
  }
  return negative ? `-${body}` : body;
}
