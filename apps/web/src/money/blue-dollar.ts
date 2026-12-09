/**
 * Preview of the USD cents stored by the withdrawal command.
 * Same rule as usdMinorFromArsAtRate in persistence: USD cents =
 * half-up(ARS cents / quote), with the quote in ARS per 1 USD. The server
 * stores the snapshot; this copy only shows it before submit.
 */
const INT64_MAX = 9223372036854775807n;

export function usdMinorFromArsAtRate(amountMinor: bigint, rateArsPerUsd: string): bigint {
  if (typeof amountMinor !== "bigint" || amountMinor <= 0n || amountMinor > INT64_MAX) {
    throw new Error("ARS amount must be a positive minor-unit integer");
  }
  const { numerator, scale } = positiveRate(rateArsPerUsd);
  const usdMinor = (amountMinor * scale + numerator / 2n) / numerator;
  if (usdMinor > INT64_MAX) {
    throw new Error("USD snapshot does not fit a money amount");
  }
  return usdMinor;
}

function positiveRate(decimal: string): { numerator: bigint; scale: bigint } {
  if (!/^(?:[1-9]\d*(?:\.\d+)?|0\.\d*[1-9]\d*)$/.test(decimal)) {
    throw new Error("blue-dollar quote must be greater than zero");
  }
  const [whole = "0", fraction = ""] = decimal.split(".");
  const digits = `${whole}${fraction}`.replace(/^0+/, "");
  return { numerator: BigInt(digits), scale: 10n ** BigInt(fraction.length) };
}
