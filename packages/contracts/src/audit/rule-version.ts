/**
 * Financial Audit — Rule version contracts.
 * EP-14-006, D-ARCH-084.
 *
 * Versioned rule identifiers for business logic that affects calculations.
 * Examples:
 * - commission.proportional-net.v1
 * - vat-calculation.v1
 * - forecast.base-90d.v1
 */

export interface RuleVersion {
  readonly rule_id: string;
  readonly version: number;
}

export function validateRuleVersion(rule: unknown): rule is RuleVersion {
  if (typeof rule !== "object" || rule === null) {
    return false;
  }

  const r = rule as Record<string, unknown>;

  if (typeof r["rule_id"] !== "string" || r["rule_id"].length === 0) {
    return false;
  }

  const pattern = /^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*)*$/;
  if (!pattern.test(r["rule_id"])) {
    return false;
  }

  if (typeof r["version"] !== "number" || !Number.isInteger(r["version"]) || r["version"] < 1) {
    return false;
  }

  return true;
}

export function formatRuleVersion(rule: RuleVersion): string {
  return `${rule.rule_id}.v${rule.version}`;
}

export function parseRuleVersion(formatted: string): RuleVersion | null {
  const pattern = /^([a-z][a-z0-9_-]*(?:\.[a-z][a-z0-9_-]*)*)\.v(\d+)$/;
  const match = formatted.match(pattern);

  if (!match) {
    return null;
  }

  return {
    rule_id: match[1]!,
    version: parseInt(match[2]!, 10),
  };
}

export function ruleVersionEquals(a: RuleVersion, b: RuleVersion): boolean {
  return a.rule_id === b.rule_id && a.version === b.version;
}
