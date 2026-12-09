/**
 * Formats an integer minor-unit amount as Argentine pesos.
 * 100000 minor is $ 1.000,00. The value stays a string; there is no binary float.
 */
export function formatArsMinor(minor: string): string {
  const trimmed = minor.trim();
  const negative = trimmed.startsWith("-");
  const digits = negative ? trimmed.slice(1) : trimmed;
  if (!/^\d+$/.test(digits)) {
    return "Importe ilegible";
  }
  const padded = digits.padStart(3, "0");
  const whole = padded.slice(0, -2).replace(/^0+(?=\d)/, "");
  const cents = padded.slice(-2);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}$ ${grouped},${cents}`;
}

/** Formats integer USD cents. 1000 minor is US$ 10,00. */
export function formatUsdMinor(minor: string): string {
  const pesos = formatArsMinor(minor);
  if (pesos === "Importe ilegible") {
    return pesos;
  }
  return pesos.replace("$", "US$");
}
