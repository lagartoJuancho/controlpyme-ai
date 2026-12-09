/**
 * Commission cents from a confirmed sale net and a seller percent.
 *
 * The percent is an exact decimal from 0 to 100 with at most two fraction
 * digits. Cents = half-up(netMinor * percent / 100). Half-up adds half the
 * divisor and divides in integers, the same direction as VAT
 * `(net * 21 + 50) / 100`. A remainder of exactly one half rounds away from
 * zero. A result of zero is kept. Floats are not used.
 */
import { isAmountMinorInInt64Range, exactRate } from "@controlpyme/shared-kernel";

const INT64_MAX = 9223372036854775807n;

export function parseCommissionPercent(value: string): string {
  if (typeof value !== "string") {
    throw new Error("commission percent must be an exact decimal");
  }
  const rate = exactRate(value.trim());
  if (rate.decimal.startsWith("-")) {
    throw new Error("commission percent must be from 0 to 100");
  }
  const [whole = "0", fraction = ""] = rate.decimal.split(".");
  if (fraction.length > 2) {
    throw new Error("commission percent has at most two decimal places");
  }
  const hundredths = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0") || "0");
  if (hundredths > 10000n) {
    throw new Error("commission percent must be from 0 to 100");
  }
  return rate.decimal;
}

export function commissionMinorFromNet(netMinor: bigint, percent: string): bigint {
  if (typeof netMinor !== "bigint" || netMinor <= 0n || netMinor > INT64_MAX) {
    throw new Error("sale net must be a positive minor-unit integer");
  }
  const canonical = parseCommissionPercent(percent);
  const [whole = "0", fraction = ""] = canonical.split(".");
  const scale = 10n ** BigInt(fraction.length);
  const numerator = BigInt(`${whole}${fraction}`);
  const divisor = 100n * scale;
  const cents = (netMinor * numerator + divisor / 2n) / divisor;
  if (!isAmountMinorInInt64Range(cents)) {
    throw new Error("commission does not fit a money amount");
  }
  return cents;
}
