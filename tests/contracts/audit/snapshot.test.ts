import { describe, expect, it } from "vitest";
import {
  type BeforeAfterSnapshot,
  parseSchemaVersion,
  type SemanticSnapshot,
  validateBeforeAfterSnapshot,
  validateSchemaVersion,
  validateSemanticSnapshot,
} from "@controlpyme/contracts";

describe("Schema version validation", () => {
  it("should validate sale.material.v1", () => {
    expect(validateSchemaVersion("sale.material.v1")).toBe(true);
  });

  it("should validate commission.base.v2", () => {
    expect(validateSchemaVersion("commission.base.v2")).toBe(true);
  });

  it("should validate forecast.cash_flow.v10", () => {
    expect(validateSchemaVersion("forecast.cash_flow.v10")).toBe(true);
  });

  it("should validate with numbers in domain", () => {
    expect(validateSchemaVersion("cash2.flow.v1")).toBe(true);
  });

  it("should reject version without v prefix", () => {
    expect(validateSchemaVersion("sale.material.1")).toBe(false);
  });

  it("should reject version with uppercase", () => {
    expect(validateSchemaVersion("Sale.material.v1")).toBe(false);
  });

  it("should reject version starting with number", () => {
    expect(validateSchemaVersion("1sale.material.v1")).toBe(false);
  });

  it("should reject version with spaces", () => {
    expect(validateSchemaVersion("sale.material .v1")).toBe(false);
  });

  it("should reject version with missing parts", () => {
    expect(validateSchemaVersion("sale.v1")).toBe(false);
  });

  it("should reject empty string", () => {
    expect(validateSchemaVersion("")).toBe(false);
  });

  it("should reject non-string", () => {
    expect(validateSchemaVersion(123)).toBe(false);
  });
});

describe("Semantic snapshot validation", () => {
  it("should validate minimal snapshot", () => {
    const snapshot: SemanticSnapshot = {
      schema_version: "sale.material.v1",
      data: { amount: 1000 },
    };
    expect(validateSemanticSnapshot(snapshot)).toBe(true);
  });

  it("should validate snapshot with complex data", () => {
    const snapshot: SemanticSnapshot = {
      schema_version: "sale.material.v1",
      data: {
        customer_id: "cust-123",
        amount: 1000,
        vat: 210,
        items: [{ id: 1, quantity: 2 }],
      },
    };
    expect(validateSemanticSnapshot(snapshot)).toBe(true);
  });

  it("should validate snapshot with null data", () => {
    const snapshot: SemanticSnapshot = {
      schema_version: "sale.material.v1",
      data: null,
    };
    expect(validateSemanticSnapshot(snapshot)).toBe(true);
  });

  it("should reject snapshot with invalid schema version", () => {
    const snapshot = {
      schema_version: "invalid",
      data: {},
    };
    expect(validateSemanticSnapshot(snapshot)).toBe(false);
  });

  it("should reject snapshot without data", () => {
    const snapshot = {
      schema_version: "sale.material.v1",
    };
    expect(validateSemanticSnapshot(snapshot)).toBe(false);
  });

  it("should reject null", () => {
    expect(validateSemanticSnapshot(null)).toBe(false);
  });

  it("should reject class instances (ORM-like dumps)", () => {
    class OrmRow {
      id = "sale-1";
    }
    expect(
      validateSemanticSnapshot({
        schema_version: "sale.material.v1",
        data: new OrmRow(),
      }),
    ).toBe(false);
  });

  it("should reject Date instances in data", () => {
    expect(
      validateSemanticSnapshot({
        schema_version: "sale.material.v1",
        data: { at: new Date("2024-01-01T00:00:00Z") },
      }),
    ).toBe(false);
  });
});

describe("Before/after snapshot validation", () => {
  it("should validate create event (before null, after present)", () => {
    const snapshot: BeforeAfterSnapshot = {
      before: null,
      after: {
        schema_version: "sale.material.v1",
        data: { id: "sale-123", amount: 1000 },
      },
    };
    expect(validateBeforeAfterSnapshot(snapshot)).toBe(true);
  });

  it("should validate delete event (before present, after null)", () => {
    const snapshot: BeforeAfterSnapshot = {
      before: {
        schema_version: "sale.material.v1",
        data: { id: "sale-123", amount: 1000 },
      },
      after: null,
    };
    expect(validateBeforeAfterSnapshot(snapshot)).toBe(true);
  });

  it("should validate update event (both present)", () => {
    const snapshot: BeforeAfterSnapshot = {
      before: {
        schema_version: "sale.material.v1",
        data: { id: "sale-123", amount: 1000 },
      },
      after: {
        schema_version: "sale.material.v1",
        data: { id: "sale-123", amount: 1500 },
      },
    };
    expect(validateBeforeAfterSnapshot(snapshot)).toBe(true);
  });

  it("should reject both null", () => {
    const snapshot = {
      before: null,
      after: null,
    };
    expect(validateBeforeAfterSnapshot(snapshot)).toBe(false);
  });

  it("should reject invalid before snapshot", () => {
    const snapshot = {
      before: {
        schema_version: "invalid",
        data: {},
      },
      after: null,
    };
    expect(validateBeforeAfterSnapshot(snapshot)).toBe(false);
  });

  it("should reject null", () => {
    expect(validateBeforeAfterSnapshot(null)).toBe(false);
  });
});

describe("Schema version parsing", () => {
  it("should parse sale.material.v1", () => {
    const parsed = parseSchemaVersion("sale.material.v1");
    expect(parsed).toEqual({
      domain: "sale",
      name: "material",
      version: 1,
    });
  });

  it("should parse commission.base.v10", () => {
    const parsed = parseSchemaVersion("commission.base.v10");
    expect(parsed).toEqual({
      domain: "commission",
      name: "base",
      version: 10,
    });
  });

  it("should parse forecast.cash_flow.v2", () => {
    const parsed = parseSchemaVersion("forecast.cash_flow.v2");
    expect(parsed).toEqual({
      domain: "forecast",
      name: "cash_flow",
      version: 2,
    });
  });

  it("should return null for invalid format", () => {
    expect(parseSchemaVersion("invalid")).toBe(null);
  });

  it("should return null for missing parts", () => {
    expect(parseSchemaVersion("sale.v1")).toBe(null);
  });
});
