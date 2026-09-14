import { text } from "drizzle-orm/pg-core";
import { persistenceSchema } from "./harness.js";
import { rowVersionColumn } from "./row-version.js";

/**
 * Technical fixture proving concurrency primitives (EP-14-003 / #39).
 * Not a product entity — no Cash/Allocation/Sale semantics.
 */
export const concurrencyProbe = persistenceSchema.table("concurrency_probe", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  rowVersion: rowVersionColumn(),
});
