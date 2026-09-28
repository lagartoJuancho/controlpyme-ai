import { describe, expect, it } from "vitest";
import {
  formatRuleVersion,
  parseRuleVersion,
  ruleVersionEquals,
  type RuleVersion,
  validateRuleVersion,
} from "@controlpyme/contracts";

describe("Rule version validation", () => {
  it("should validate simple rule version", () => {
    const rule: RuleVersion = {
      rule_id: "vat-calculation",
      version: 1,
    };
    expect(validateRuleVersion(rule)).toBe(true);
  });

  it("should validate rule with dots in ID", () => {
    const rule: RuleVersion = {
      rule_id: "commission.proportional-net",
      version: 2,
    };
    expect(validateRuleVersion(rule)).toBe(true);
  });

  it("should validate rule with hyphens in ID", () => {
    const rule: RuleVersion = {
      rule_id: "forecast.base-90d",
      version: 1,
    };
    expect(validateRuleVersion(rule)).toBe(true);
  });

  it("should validate rule with underscores in ID", () => {
    const rule: RuleVersion = {
      rule_id: "cash_flow.projection",
      version: 3,
    };
    expect(validateRuleVersion(rule)).toBe(true);
  });

  it("should reject null", () => {
    expect(validateRuleVersion(null)).toBe(false);
  });

  it("should reject missing rule_id", () => {
    const rule = {
      version: 1,
    };
    expect(validateRuleVersion(rule)).toBe(false);
  });

  it("should reject empty rule_id", () => {
    const rule = {
      rule_id: "",
      version: 1,
    };
    expect(validateRuleVersion(rule)).toBe(false);
  });

  it("should reject rule_id starting with number", () => {
    const rule = {
      rule_id: "1vat-calculation",
      version: 1,
    };
    expect(validateRuleVersion(rule)).toBe(false);
  });

  it("should reject rule_id with uppercase", () => {
    const rule = {
      rule_id: "VAT-calculation",
      version: 1,
    };
    expect(validateRuleVersion(rule)).toBe(false);
  });

  it("should reject rule_id with spaces", () => {
    const rule = {
      rule_id: "vat calculation",
      version: 1,
    };
    expect(validateRuleVersion(rule)).toBe(false);
  });

  it("should reject missing version", () => {
    const rule = {
      rule_id: "vat-calculation",
    };
    expect(validateRuleVersion(rule)).toBe(false);
  });

  it("should reject version zero", () => {
    const rule = {
      rule_id: "vat-calculation",
      version: 0,
    };
    expect(validateRuleVersion(rule)).toBe(false);
  });

  it("should reject negative version", () => {
    const rule = {
      rule_id: "vat-calculation",
      version: -1,
    };
    expect(validateRuleVersion(rule)).toBe(false);
  });

  it("should reject non-integer version", () => {
    const rule = {
      rule_id: "vat-calculation",
      version: 1.5,
    };
    expect(validateRuleVersion(rule)).toBe(false);
  });
});

describe("Rule version formatting", () => {
  it("should format simple rule version", () => {
    const rule: RuleVersion = {
      rule_id: "vat-calculation",
      version: 1,
    };
    expect(formatRuleVersion(rule)).toBe("vat-calculation.v1");
  });

  it("should format rule with multiple segments", () => {
    const rule: RuleVersion = {
      rule_id: "commission.proportional-net",
      version: 2,
    };
    expect(formatRuleVersion(rule)).toBe("commission.proportional-net.v2");
  });

  it("should format rule with high version number", () => {
    const rule: RuleVersion = {
      rule_id: "forecast.base-90d",
      version: 42,
    };
    expect(formatRuleVersion(rule)).toBe("forecast.base-90d.v42");
  });
});

describe("Rule version parsing", () => {
  it("should parse simple rule version", () => {
    const parsed = parseRuleVersion("vat-calculation.v1");
    expect(parsed).toEqual({
      rule_id: "vat-calculation",
      version: 1,
    });
  });

  it("should parse rule with multiple segments", () => {
    const parsed = parseRuleVersion("commission.proportional-net.v2");
    expect(parsed).toEqual({
      rule_id: "commission.proportional-net",
      version: 2,
    });
  });

  it("should parse rule with underscores", () => {
    const parsed = parseRuleVersion("cash_flow.projection.v3");
    expect(parsed).toEqual({
      rule_id: "cash_flow.projection",
      version: 3,
    });
  });

  it("should parse rule with high version number", () => {
    const parsed = parseRuleVersion("forecast.base-90d.v42");
    expect(parsed).toEqual({
      rule_id: "forecast.base-90d",
      version: 42,
    });
  });

  it("should return null for invalid format", () => {
    expect(parseRuleVersion("invalid")).toBe(null);
  });

  it("should return null for missing v prefix", () => {
    expect(parseRuleVersion("vat-calculation.1")).toBe(null);
  });

  it("should return null for uppercase", () => {
    expect(parseRuleVersion("VAT-calculation.v1")).toBe(null);
  });

  it("should return null for empty string", () => {
    expect(parseRuleVersion("")).toBe(null);
  });

  it("should roundtrip format and parse", () => {
    const original: RuleVersion = {
      rule_id: "commission.proportional-net",
      version: 5,
    };
    const formatted = formatRuleVersion(original);
    const parsed = parseRuleVersion(formatted);
    expect(parsed).toEqual(original);
  });
});

describe("Rule version equality", () => {
  it("should identify equal rule versions", () => {
    const a: RuleVersion = {
      rule_id: "vat-calculation",
      version: 1,
    };
    const b: RuleVersion = {
      rule_id: "vat-calculation",
      version: 1,
    };
    expect(ruleVersionEquals(a, b)).toBe(true);
  });

  it("should detect different rule IDs", () => {
    const a: RuleVersion = {
      rule_id: "vat-calculation",
      version: 1,
    };
    const b: RuleVersion = {
      rule_id: "commission",
      version: 1,
    };
    expect(ruleVersionEquals(a, b)).toBe(false);
  });

  it("should detect different versions", () => {
    const a: RuleVersion = {
      rule_id: "vat-calculation",
      version: 1,
    };
    const b: RuleVersion = {
      rule_id: "vat-calculation",
      version: 2,
    };
    expect(ruleVersionEquals(a, b)).toBe(false);
  });
});
