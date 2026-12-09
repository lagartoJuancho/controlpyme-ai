/**
 * Parses an Argentine peso amount into integer minor units.
 * "1.000,50" and "1000,50" are 100050. A whole peso amount is two implicit cents.
 */
const MAX_MINOR = 9223372036854775807n;

export function parseArsToMinor(
  value: string,
  options?: { allowZero?: boolean },
): string | undefined {
  const compact = value.trim().replaceAll(" ", "").replace(/^\$/, "");
  const withCents = /^(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})$/.exec(compact);
  const wholeOnly = /^(\d{1,3}(?:\.\d{3})+|\d+)$/.exec(compact);
  const matched = withCents ?? wholeOnly;
  if (matched === null) {
    return undefined;
  }
  const whole = matched[1]?.replaceAll(".", "");
  const cents = withCents?.[2] ?? "00";
  if (whole === undefined || !/^\d+$/.test(whole) || (whole.length > 1 && whole.startsWith("0"))) {
    return undefined;
  }
  const minor = BigInt(whole) * 100n + BigInt(cents);
  if (minor < 0n || minor > MAX_MINOR || (minor === 0n && options?.allowZero !== true)) {
    return undefined;
  }
  return minor.toString();
}
