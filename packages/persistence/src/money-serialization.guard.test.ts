/**
 * Serialization / type guards for persistence Money helpers (EP-14-003 / #38).
 * Ensures authoritative primitives never use JS number for material amounts.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { getTableColumns } from "drizzle-orm";
import { moneyRateProbe } from "./schema/money-rate-probe.js";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("Money persistence serialization guards", () => {
  it("amount_minor is PgBigInt64 and rate is PgNumeric string dataType", () => {
    const cols = getTableColumns(moneyRateProbe);
    expect(cols.amountMinor.columnType).toBe("PgBigInt64");
    expect(cols.amountMinor.dataType).toBe("bigint");
    expect(cols.rate.columnType).toBe("PgNumeric");
    expect(cols.rate.dataType).toBe("string");
  });

  it("source never configures bigint/numeric with mode number", () => {
    const moneyColumns = readFileSync(join(packageRoot, "src/schema/money-columns.ts"), "utf8");
    expect(moneyColumns).toContain('{ mode: "bigint" }');
    expect(moneyColumns).toContain('{ mode: "string" }');
    expect(moneyColumns).not.toMatch(/mode:\s*["']number["']/);
  });
});
