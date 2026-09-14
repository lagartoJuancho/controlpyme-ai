/**
 * Reusable `row_version` column for optimistic locking (D-ARCH-049).
 * No financial / aggregate semantics — physical INTEGER only.
 */
import { integer } from "drizzle-orm/pg-core";

/**
 * Mutable-row version counter. NOT NULL, default 1.
 * Callers must compare-and-swap on update; never overwrite silently.
 */
export function rowVersionColumn(name = "row_version") {
  return integer(name).notNull().default(1);
}
