/**
 * PostgreSQL round-trip proofs for Money BIGINT + ExactRate NUMERIC (EP-14-003 / #38).
 */
import {
  exactRate,
  exactRateFromUnknown,
  exactRatesEqual,
  money,
  wouldLosePrecisionAsNumber,
} from "@controlpyme/shared-kernel";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyMigrations,
  assertPostgreSqlMajor18,
  createPersistenceClient,
  executeExplicitSql,
  type PersistenceClient,
} from "./client.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { exactRateFromRow, exactRateToBind, moneyFromRow, moneyToBind } from "./money-adapters.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("Money/rate exact persistence (PostgreSQL)", () => {
  let client: PersistenceClient;

  beforeAll(async () => {
    client = createPersistenceClient({
      connectionString: resolveHarnessConnectionString(process.env),
    });
    await assertPostgreSqlMajor18(client);
    await applyMigrations(client);
  });

  afterAll(async () => {
    await client.close();
  });

  it("round-trips BIGINT amount_minor for extremes, signs, and unsafe integers", async () => {
    const samples: readonly bigint[] = [
      0n,
      1n,
      -1n,
      BigInt(Number.MAX_SAFE_INTEGER),
      BigInt(Number.MAX_SAFE_INTEGER) + 10n,
      -(BigInt(Number.MAX_SAFE_INTEGER) + 10n),
      -(2n ** 63n),
      2n ** 63n - 1n,
    ];

    for (const amount of samples) {
      if (amount > BigInt(Number.MAX_SAFE_INTEGER) || amount < -BigInt(Number.MAX_SAFE_INTEGER)) {
        expect(wouldLosePrecisionAsNumber(amount)).toBe(true);
      }

      const bind = moneyToBind(money(amount, "ARS"));
      const inserted = await executeExplicitSql<{
        amount_minor: string;
        currency: string;
      }>(
        client,
        `INSERT INTO persistence.money_rate_probe(amount_minor, currency, rate)
         VALUES ($1::bigint, $2, $3::numeric)
         RETURNING amount_minor::text AS amount_minor, currency`,
        [bind.amount_minor, bind.currency, exactRateToBind(exactRate("0.21"))],
      );

      expect(inserted.rows).toHaveLength(1);
      const row = inserted.rows[0]!;
      expect(row.currency.trim()).toBe("ARS");
      expect(row.amount_minor).toBe(amount.toString(10));

      const restored = moneyFromRow(row);
      expect(restored).toEqual(money(amount, "ARS"));
      expect(typeof restored.amountMinor).toBe("bigint");
    }
  });

  it("stores and recovers currency without implicit default", async () => {
    const bind = moneyToBind(money(100n, "USD"));
    const inserted = await executeExplicitSql<{ currency: string }>(
      client,
      `INSERT INTO persistence.money_rate_probe(amount_minor, currency, rate)
       VALUES ($1::bigint, $2, '1')
       RETURNING currency`,
      [bind.amount_minor, bind.currency],
    );
    expect(inserted.rows[0]?.currency.trim()).toBe("USD");

    await expect(
      executeExplicitSql(
        client,
        `INSERT INTO persistence.money_rate_probe(amount_minor, rate) VALUES (1, '1')`,
      ),
    ).rejects.toThrow(/currency|not-null|null value/i);
  });

  it("round-trips NUMERIC rates at approved fixture scales without float", async () => {
    const rates = ["0", "0.21", "0.2100", "21", "21.500", "0.000001", "100.000000"] as const;

    for (const decimal of rates) {
      const rate = exactRate(decimal);
      const inserted = await executeExplicitSql<{ rate: string; equal: boolean }>(
        client,
        `INSERT INTO persistence.money_rate_probe(amount_minor, currency, rate)
         VALUES (0, 'EUR', $1::numeric)
         RETURNING rate::text AS rate, (rate = $1::numeric) AS equal`,
        [exactRateToBind(rate)],
      );
      expect(inserted.rows[0]?.equal).toBe(true);
      expect(exactRatesEqual(exactRateFromRow(inserted.rows[0]!.rate), rate)).toBe(true);
    }
  });

  it("rejects invalid rate formats at the shared-kernel boundary before persistence", () => {
    expect(() => exactRate("1e-2")).toThrow(/invalid decimal format/i);
    expect(() => exactRateFromUnknown(0.21)).toThrow(/must not be a JS number/i);
    expect(() => exactRateFromRow(0.21)).toThrow(/must not be a JS number/i);
  });
});
