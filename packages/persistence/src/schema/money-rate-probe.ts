import { bigint } from "drizzle-orm/pg-core";
import { persistenceSchema } from "./harness.js";
import { amountMinorColumn, currencyColumn, exactRateColumn } from "./money-columns.js";

/**
 * Technical fixture proving Money/rate exact persistence (EP-14-003 / #38).
 * Not a product entity — no Sales/Tax/Commission semantics.
 */
export const moneyRateProbe = persistenceSchema.table("money_rate_probe", {
  id: bigint("id", { mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity(),
  amountMinor: amountMinorColumn(),
  currency: currencyColumn(),
  rate: exactRateColumn(),
});
