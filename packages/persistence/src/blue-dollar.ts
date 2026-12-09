/**
 * USD cents for an ARS amount at a blue-dollar quote (ARS per 1 USD).
 *
 * The quote is an exact positive decimal. The ARS amount is integer cents.
 * USD cents = half-up(amountMinor / quote). Half-up adds half the divisor,
 * then divides in integers, the same direction as VAT
 * `(net * 21 + 50) / 100`. A remainder of exactly one half rounds away from
 * zero. The stored snapshot is that integer, which is two decimal places of
 * USD. A result of zero is kept. Floats are not used.
 */
import { isAmountMinorInInt64Range, exactRate } from "@controlpyme/shared-kernel";

const INT64_MAX = 9223372036854775807n;

export function usdMinorFromArsAtRate(amountMinor: bigint, rateArsPerUsd: string): bigint {
  if (typeof amountMinor !== "bigint" || amountMinor <= 0n || amountMinor > INT64_MAX) {
    throw new Error("ARS amount must be a positive minor-unit integer");
  }
  const { numerator, scale } = positiveRate(rateArsPerUsd);
  const usdMinor = (amountMinor * scale + numerator / 2n) / numerator;
  if (!isAmountMinorInInt64Range(usdMinor)) {
    throw new Error("USD snapshot does not fit a money amount");
  }
  return usdMinor;
}

function positiveRate(decimal: string): { numerator: bigint; scale: bigint } {
  const rate = exactRate(decimal);
  if (rate.decimal.startsWith("-")) {
    throw new Error("blue-dollar quote must be greater than zero");
  }
  const [whole = "0", fraction = ""] = rate.decimal.split(".");
  const digits = `${whole}${fraction}`.replace(/^0+/, "");
  if (digits.length === 0) {
    throw new Error("blue-dollar quote must be greater than zero");
  }
  return { numerator: BigInt(digits), scale: 10n ** BigInt(fraction.length) };
}
