/**
 * Reads a blue-dollar quote typed as Argentine pesos per dollar.
 * "1.450,50" and "1450.50" are the exact decimal "1450.50".
 * An empty field means the withdrawal has no quote.
 */
const POSITIVE_DECIMAL = /^(?:[1-9]\d*(?:\.\d+)?|0\.\d*[1-9]\d*)$/;

export function parseBlueRate(value: string): string | undefined {
  const compact = value.trim().replaceAll(" ", "");
  if (compact === "") {
    return undefined;
  }
  const decimal = compact.includes(",") ? argentineDecimal(compact) : dottedDecimal(compact);
  if (decimal === undefined || !POSITIVE_DECIMAL.test(decimal)) {
    return undefined;
  }
  return decimal;
}

function argentineDecimal(value: string): string | undefined {
  const parts = value.split(",");
  if (parts.length !== 2) {
    return undefined;
  }
  const [wholeRaw, fraction] = parts;
  if (
    wholeRaw === undefined ||
    fraction === undefined ||
    fraction.length === 0 ||
    !/^\d+$/.test(fraction)
  ) {
    return undefined;
  }
  const whole = wholeRaw.replaceAll(".", "");
  if (!/^\d+$/.test(whole) || (whole.length > 1 && whole.startsWith("0"))) {
    return undefined;
  }
  const trimmed = whole.replace(/^0+(?=\d)/, "");
  return `${trimmed}.${fraction}`;
}

function dottedDecimal(value: string): string | undefined {
  if (/^\d{1,3}(?:\.\d{3})+$/.test(value)) {
    return value.replaceAll(".", "");
  }
  return value;
}
