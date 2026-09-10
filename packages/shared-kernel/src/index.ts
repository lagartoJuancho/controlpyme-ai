/**
 * Public entrypoint for @controlpyme/shared-kernel.
 * Ownership: platform. Shared Kernel stays minimum (D-ARCH-005).
 * Includes foundational ID + Money/rate persistence primitives required before
 * financial vertical slices. WorkspaceContext, IVA/Commission business rules,
 * Allocation, Cash, Forecast, documents, review policy, AI extraction and
 * business Audit remain out of scope here.
 */
export const sharedKernelPackage = {
  name: "@controlpyme/shared-kernel",
  ownership: "platform",
  policy: "minimum",
} as const;

export { assertUuidV7, isUuidV7, newMaterialId } from "./ids.js";
export {
  assertIso4217CurrencyCode,
  isIso4217CurrencyCode,
  type Iso4217CurrencyCode,
} from "./currency.js";
export {
  assertSafeNumberCoercionForbidden,
  isAmountMinorInInt64Range,
  money,
  moneyRequireCurrency,
  parseMoney,
  serializeMoney,
  wouldLosePrecisionAsNumber,
  type Money,
  type MoneyWire,
} from "./money.js";
export {
  exactRate,
  exactRateFromUnknown,
  exactRatesEqual,
  isExactDecimalString,
  type ExactRate,
} from "./rate.js";
