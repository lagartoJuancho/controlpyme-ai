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

/**
 * Safe linear-time exact decimal validator (avoids polynomial ReDoS).
 * Accepts: "-123.45", "0.5", "42", "0", rejects: "01", "1e3", ".5", "1.", "abc".
 */
export function isExactDecimalString(value: string): boolean {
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
    if (i + 1 === value.length) return true;
    const nextChar = value[i + 1];
    if (nextChar === undefined || nextChar !== ".") return false;
    i += 2;
    if (i >= value.length) return false;
    while (i < value.length) {
      const char = value[i];
      if (char === undefined || char < "0" || char > "9") return false;
      i++;
    }
    return true;
  }
  if (startChar < "1" || startChar > "9") return false;
  i++;
  while (i < value.length) {
    const char = value[i];
    if (char === undefined) break;
    if (char < "0" || char > "9") break;
    i++;
  }
  if (i === value.length) return true;
  const dotChar = value[i];
  if (dotChar === undefined || dotChar !== ".") return false;
  i++;
  if (i >= value.length) return false;
  while (i < value.length) {
    const char = value[i];
    if (char === undefined || char < "0" || char > "9") return false;
    i++;
  }
  return true;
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

/**
 * Linear trim of leading zeros from whole part, preserving at least one digit.
 * "00123" → "123", "000" → "0", "0" → "0"
 */
function trimLeadingZeros(s: string): string {
  let i = 0;
  while (i < s.length - 1 && s[i] === "0") {
    i++;
  }
  return s.slice(i);
}

/**
 * Linear trim of trailing zeros from fraction part.
 * "12300" → "123", "000" → "", "0" → ""
 */
function trimTrailingZeros(s: string): string {
  let i = s.length - 1;
  while (i >= 0 && s[i] === "0") {
    i--;
  }
  return s.slice(0, i + 1);
}

function normalizeExactDecimal(decimal: string): string {
  const negative = decimal.startsWith("-");
  const raw = negative ? decimal.slice(1) : decimal;
  const [wholePart = "0", fractionPart = ""] = raw.split(".");
  const whole = trimLeadingZeros(wholePart);
  const fraction = trimTrailingZeros(fractionPart);
  const body = fraction.length > 0 ? `${whole}.${fraction}` : whole;
  if (body === "0") {
    return "0";
  }
  return negative ? `-${body}` : body;
}
