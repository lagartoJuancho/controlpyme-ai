import { describe, expect, it } from "vitest";
import { getTableColumns } from "drizzle-orm";
import { moneyRateProbe } from "./money-rate-probe.js";

describe("Money/rate column helpers", () => {
  it("maps amount_minor BIGINT, currency CHAR(3) without default, rate NUMERIC", () => {
    const cols = getTableColumns(moneyRateProbe);

    expect(cols.amountMinor.name).toBe("amount_minor");
    expect(cols.amountMinor.columnType).toBe("PgBigInt64");
    expect(cols.amountMinor.getSQLType()).toBe("bigint");
    expect(cols.amountMinor.notNull).toBe(true);
    expect(cols.amountMinor.hasDefault).toBe(false);

    expect(cols.currency.name).toBe("currency");
    expect(cols.currency.columnType).toBe("PgChar");
    expect(cols.currency.getSQLType()).toBe("char(3)");
    expect(cols.currency.notNull).toBe(true);
    expect(cols.currency.hasDefault).toBe(false);

    expect(cols.rate.name).toBe("rate");
    expect(cols.rate.columnType).toBe("PgNumeric");
    expect(cols.rate.getSQLType()).toBe("numeric");
    expect(cols.rate.dataType).toBe("string");
    expect(cols.rate.notNull).toBe(true);
    expect(cols.rate.hasDefault).toBe(false);
  });
});
