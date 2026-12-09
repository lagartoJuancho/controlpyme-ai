import { pgSchema } from "drizzle-orm/pg-core";

/** Monetary allocations. Document reconciliation stays in a later epic. */
export const reconciliationSchema = pgSchema("reconciliation");
