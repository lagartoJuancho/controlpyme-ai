import { describe, expect, it } from "vitest";
import { getTableColumns } from "drizzle-orm";
import { concurrencyProbe } from "./concurrency-probe.js";

describe("row_version column helper", () => {
  it("maps INTEGER NOT NULL DEFAULT 1 on concurrency_probe fixture", () => {
    const cols = getTableColumns(concurrencyProbe);

    expect(cols.id.name).toBe("id");
    expect(cols.label.name).toBe("label");
    expect(cols.rowVersion.name).toBe("row_version");
    expect(cols.rowVersion.columnType).toBe("PgInteger");
    expect(cols.rowVersion.getSQLType()).toBe("integer");
    expect(cols.rowVersion.notNull).toBe(true);
    expect(cols.rowVersion.hasDefault).toBe(true);
  });
});
