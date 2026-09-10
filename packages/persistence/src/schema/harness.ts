import { bigint, pgSchema, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Logical schema for persistence foundation markers only.
 * Product module schemas (sales, expenses, …) are out of fixture scope.
 */
export const persistenceSchema = pgSchema("persistence");

/**
 * Harness probe table — not a product entity.
 * Exists so migration apply + real SQL round-trip can be proven against PostgreSQL 18.
 */
export const harnessProbe = persistenceSchema.table("harness_probe", {
  id: bigint("id", { mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity(),
  note: text("note").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});
