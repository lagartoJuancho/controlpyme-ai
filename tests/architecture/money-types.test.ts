/**
 * Architecture/type guards: Money authority is bigint, not JS number (EP-14-003 / #38).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { money, serializeMoney, type Money, type MoneyWire } from "@controlpyme/shared-kernel";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

describe("Money architecture type authority", () => {
  it("Money.amountMinor is bigint and wire amount_minor is string", () => {
    type AssertExact<T, U> = [T] extends [U] ? ([U] extends [T] ? true : false) : false;
    const amountIsBigint: AssertExact<Money["amountMinor"], bigint> = true;
    const amountIsNotNumber: AssertExact<Money["amountMinor"], number> = false;
    const wireIsString: AssertExact<MoneyWire["amount_minor"], string> = true;
    const wireIsNotNumber: AssertExact<MoneyWire["amount_minor"], number> = false;

    expect(amountIsBigint).toBe(true);
    expect(amountIsNotNumber).toBe(false);
    expect(wireIsString).toBe(true);
    expect(wireIsNotNumber).toBe(false);

    const value = money(39_930_000n, "ARS");
    expect(typeof value.amountMinor).toBe("bigint");
    expect(typeof serializeMoney(value).amount_minor).toBe("string");
  });

  it("shared-kernel Money source does not use number for amountMinor", () => {
    const moneySource = readFileSync(join(repoRoot, "packages/shared-kernel/src/money.ts"), "utf8");
    expect(moneySource).toMatch(/amountMinor:\s*bigint/);
    expect(moneySource).toMatch(/amount_minor:\s*string/);
    expect(moneySource).not.toMatch(/amountMinor:\s*number/);
    expect(moneySource).not.toMatch(/amount_minor:\s*number/);
  });
});
