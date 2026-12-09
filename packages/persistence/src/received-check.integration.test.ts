/**
 * Received checks and withholdings against PostgreSQL 18.
 * The face amount stays out of cash until the check clears. A bounce before
 * clear restores the receivable. A cleared check cannot bounce.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CollectionError,
  readAccountBalance,
  readConsolidatedCash,
  recordCollection,
} from "./collection.js";
import { confirmSale, readConfirmedSale } from "./confirmed-sale.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { openFinancialAccount, registerCompany, registerParty } from "./master-data.js";
import {
  CheckError,
  bounceReceivedCheck,
  clearReceivedCheck,
  depositReceivedCheck,
  listReceivedChecks,
} from "./received-check.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("received checks and withholdings (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const sellerUser = randomUUID();
  const otherSellerUser = randomUUID();
  const adminUser = randomUUID();
  const operatorUser = randomUUID();
  const customerPartyId = randomUUID();
  const sellerPartyId = randomUUID();
  const otherSellerPartyId = randomUUID();
  const cashAccountId = randomUUID();
  const bankAccountId = randomUUID();

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    runtime = runtimePool(pool);
    await pool.query(
      `INSERT INTO access.workspace (id, name, workos_organization_id) VALUES ($1, 'Taller A', $2), ($3, 'Taller B', $4)`,
      [workspaceA, `org-${workspaceA}`, workspaceB, `org-${workspaceB}`],
    );
    await pool.query(
      `INSERT INTO access."user" (id, workos_user_id, email)
       VALUES ($1, $2, $3), ($4, $5, $6), ($7, $8, $9), ($10, $11, $12)`,
      [
        sellerUser,
        `wos-${sellerUser}`,
        `${sellerUser}@example.com`,
        otherSellerUser,
        `wos-${otherSellerUser}`,
        `${otherSellerUser}@example.com`,
        adminUser,
        `wos-${adminUser}`,
        `${adminUser}@example.com`,
        operatorUser,
        `wos-${operatorUser}`,
        `${operatorUser}@example.com`,
      ],
    );
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status)
       VALUES ($1, $2, 'SELLER', 'ACTIVE'), ($1, $3, 'SELLER', 'ACTIVE'),
              ($1, $4, 'ADMIN', 'ACTIVE'), ($1, $5, 'OPERATOR', 'ACTIVE')`,
      [workspaceA, sellerUser, otherSellerUser, adminUser, operatorUser],
    );
    await registerCompany(
      runtime,
      identity(workspaceA, adminUser, "company", { legalName: "Taller Norte SRL" }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "customer", {
        partyId: customerPartyId,
        displayName: "Cliente Norte",
        customer: true,
        seller: false,
      }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "seller", {
        partyId: sellerPartyId,
        displayName: "Vendedora Norte",
        customer: false,
        seller: true,
        sellerUserId: sellerUser,
      }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "other-seller", {
        partyId: otherSellerPartyId,
        displayName: "Otro vendedor",
        customer: false,
        seller: true,
        sellerUserId: otherSellerUser,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "cash", {
        accountId: cashAccountId,
        name: "Efectivo local",
        kind: "cash",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "bank", {
        accountId: bankAccountId,
        name: "Banco Nación",
        kind: "bank",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
      }),
    );
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
    await pool.query(
      `DELETE FROM reconciliation.collection_allocation_reversal WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM treasury.received_check WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(
      `DELETE FROM reconciliation.collection_sale_allocation WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM treasury.cash_movement WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM treasury.collection WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(
      `DELETE FROM treasury.commission_cash_movement WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(
      `DELETE FROM commissions.commission_payment WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(
      `DELETE FROM commissions.sale_commission WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM sales.receivable WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM sales.sale WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.customer WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.seller WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.party WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(
      `DELETE FROM treasury.financial_account WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM organization.company WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM system.outbox_message WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM system.idempotency_record WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM audit.command_audit_event WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM access.membership WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM access."user" WHERE id = ANY($1::uuid[])`, [
      [sellerUser, otherSellerUser, adminUser, operatorUser],
    ]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
  });

  it("applies a withholding to the receivable and keeps it out of cash", async () => {
    const confirmed = await confirmSale(
      runtime,
      sale(workspaceA, adminUser, customerPartyId, sellerPartyId, "100000"),
    );
    const face = confirmed.result.netAmountMinor;
    const withholding = confirmed.result.vatAmountMinor;
    const total = confirmed.result.totalAmountMinor;
    const collected = await recordCollection(runtime, {
      ...command(workspaceA, operatorUser, "withholding-cash"),
      collectionId: randomUUID(),
      customerPartyId,
      financialAccountId: cashAccountId,
      amountMinor: face,
      withholdingAmountMinor: withholding,
      withholdingKind: "ganancias",
      collectionDate: "2026-12-09",
      currency: "ARS",
      allocations: [{ saleId: confirmed.result.saleId, amountMinor: total }],
    });
    expect(collected.result).toMatchObject({
      cashMoved: true,
      withholdingAmountMinor: withholding,
      instrument: "account",
      unallocatedAmountMinor: "0",
    });
    const open = await readConfirmedSale(runtime, workspaceA, confirmed.result.saleId);
    expect(open.receivableOpenAmountMinor).toBe("0");
    await expect(readAccountBalance(runtime, workspaceA, cashAccountId)).resolves.toBe(face);
  });

  it("holds a check out of cash until it clears, and restores the receivable if it bounces first", async () => {
    const confirmed = await confirmSale(
      runtime,
      sale(workspaceA, adminUser, customerPartyId, sellerPartyId, "100000"),
    );
    const face = confirmed.result.netAmountMinor;
    const withholding = confirmed.result.vatAmountMinor;
    const total = confirmed.result.totalAmountMinor;
    const collectionId = randomUUID();
    const recorded = await recordCollection(runtime, {
      ...command(workspaceA, sellerUser, "seller-check"),
      collectionId,
      customerPartyId,
      amountMinor: face,
      withholdingAmountMinor: withholding,
      withholdingKind: "iibb",
      check: { checkNumber: "5544", issuerBank: "Nación", dueDate: "2026-12-20" },
      collectionDate: "2026-12-09",
      currency: "ARS",
      allocations: [{ saleId: confirmed.result.saleId, amountMinor: total }],
    });
    const checkId = recorded.result.checkId;
    expect(checkId).toEqual(expect.any(String));
    expect(recorded.result.cashMoved).toBe(false);
    const replayed = await recordCollection(runtime, {
      ...command(workspaceA, sellerUser, "seller-check"),
      collectionId,
      customerPartyId,
      amountMinor: face,
      withholdingAmountMinor: withholding,
      withholdingKind: "iibb",
      check: { checkNumber: "5544", issuerBank: "Nación", dueDate: "2026-12-20" },
      collectionDate: "2026-12-09",
      currency: "ARS",
      allocations: [{ saleId: confirmed.result.saleId, amountMinor: total }],
    });
    expect(replayed.replayed).toBe(true);
    expect(replayed.result.checkId).toBe(checkId);

    const open = await readConfirmedSale(runtime, workspaceA, confirmed.result.saleId);
    expect(open.receivableOpenAmountMinor).toBe("0");
    const cashBefore = await readConsolidatedCash(runtime, workspaceA);

    const own = await listReceivedChecks(runtime, workspaceA, sellerPartyId, null);
    const other = await listReceivedChecks(runtime, workspaceA, otherSellerPartyId, null);
    expect(own.some((row) => row.checkId === checkId)).toBe(true);
    expect(other.some((row) => row.checkId === checkId)).toBe(false);

    await expect(
      depositReceivedCheck(runtime, {
        ...command(workspaceA, sellerUser, "seller-deposit"),
        checkId: checkId ?? "",
        depositDate: "2026-12-10",
      }),
    ).rejects.toBeInstanceOf(CheckError);

    await depositReceivedCheck(runtime, {
      ...command(workspaceA, operatorUser, "deposit"),
      checkId: checkId ?? "",
      depositDate: "2026-12-10",
    });
    await expect(readConsolidatedCash(runtime, workspaceA)).resolves.toBe(cashBefore);

    const cleared = await clearReceivedCheck(runtime, {
      ...command(workspaceA, operatorUser, "clear"),
      checkId: checkId ?? "",
      financialAccountId: bankAccountId,
      clearDate: "2026-12-12",
    });
    expect(cleared.result.amountMinor).toBe(face);
    await expect(readAccountBalance(runtime, workspaceA, bankAccountId)).resolves.toBe(face);
    await expect(
      bounceReceivedCheck(runtime, {
        ...command(workspaceA, adminUser, "bounce-cleared"),
        checkId: checkId ?? "",
        bounceDate: "2026-12-13",
      }),
    ).rejects.toBeInstanceOf(CheckError);

    const bouncedSale = await confirmSale(
      runtime,
      sale(workspaceA, adminUser, customerPartyId, otherSellerPartyId, "10000"),
    );
    const bounced = await recordCollection(runtime, {
      ...command(workspaceA, adminUser, "bounce-check"),
      collectionId: randomUUID(),
      customerPartyId,
      amountMinor: bouncedSale.result.netAmountMinor,
      withholdingAmountMinor: bouncedSale.result.vatAmountMinor,
      withholdingKind: "suss",
      check: { checkNumber: "9", issuerBank: "Provincia", dueDate: "2026-12-28" },
      collectionDate: "2026-12-09",
      currency: "ARS",
      allocations: [
        { saleId: bouncedSale.result.saleId, amountMinor: bouncedSale.result.totalAmountMinor },
      ],
    });
    await bounceReceivedCheck(runtime, {
      ...command(workspaceA, operatorUser, "bounce"),
      checkId: bounced.result.checkId ?? "",
      bounceDate: "2026-12-16",
    });
    const restored = await readConfirmedSale(runtime, workspaceA, bouncedSale.result.saleId);
    expect(restored.receivableOpenAmountMinor).toBe(bouncedSale.result.totalAmountMinor);
    await expect(readAccountBalance(runtime, workspaceA, bankAccountId)).resolves.toBe(face);

    await expect(
      recordCollection(runtime, {
        ...command(workspaceA, adminUser, "over-receivable"),
        collectionId: randomUUID(),
        customerPartyId,
        financialAccountId: cashAccountId,
        amountMinor: "200000",
        withholdingAmountMinor: "1",
        withholdingKind: "otra",
        collectionDate: "2026-12-09",
        currency: "ARS",
        allocations: [{ saleId: bouncedSale.result.saleId, amountMinor: "200001" }],
      }),
    ).rejects.toBeInstanceOf(CollectionError);

    const client = await pool.connect();
    try {
      const hidden = await asRuntime(client, workspaceB, async (query) => {
        const checks = await query.query(`SELECT 1 FROM treasury.received_check`);
        return checks.rowCount ?? 0;
      });
      expect(hidden).toBe(0);
      const visible = await asRuntime(client, null, async (query) => {
        const checks = await query.query(`SELECT 1 FROM treasury.received_check`);
        return checks.rowCount ?? 0;
      });
      expect(visible).toBe(0);
    } finally {
      client.release();
    }
  });
});

function command(workspaceId: string, actorId: string, idempotencyKey: string) {
  return {
    workspaceId,
    actorId,
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
  };
}

function identity<T extends Record<string, unknown>>(
  workspaceId: string,
  actorId: string,
  idempotencyKey: string,
  fields: T,
) {
  return {
    workspaceId,
    actorId,
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    ...fields,
  };
}

function sale(
  workspaceId: string,
  actorId: string,
  customerPartyId: string,
  sellerPartyId: string,
  netAmountMinor: string,
) {
  return {
    workspaceId,
    actorId,
    idempotencyKey: randomUUID(),
    commandId: randomUUID(),
    correlationId: randomUUID(),
    saleId: randomUUID(),
    customerPartyId,
    sellerPartyId,
    description: "Repuesto",
    saleDate: "2026-12-01",
    dueDate: "2026-12-31",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor,
  };
}

function runtimePool(pool: pg.Pool): pg.Pool {
  return {
    connect: async () => {
      const client = await pool.connect();
      const query = client.query.bind(client) as (...params: unknown[]) => Promise<pg.QueryResult>;
      const release = client.release.bind(client);
      client.query = ((...params: unknown[]) => {
        const first = params[0];
        const text =
          typeof first === "string"
            ? first
            : first !== null && typeof first === "object" && "text" in first
              ? String(first.text)
              : "";
        const callback = typeof params[params.length - 1] === "function";
        if (callback || !text.startsWith("BEGIN ISOLATION LEVEL")) {
          return query(...params);
        }
        return Promise.resolve(query(...params)).then(async (result) => {
          await query("SET LOCAL SESSION AUTHORIZATION controlpyme_runtime");
          return result;
        });
      }) as pg.PoolClient["query"];
      client.release = ((err?: Error | boolean) => {
        client.query = query as pg.PoolClient["query"];
        release(err);
      }) as pg.PoolClient["release"];
      return client;
    },
  } as unknown as pg.Pool;
}

async function asRuntime<T>(
  client: pg.PoolClient,
  workspaceId: string | null,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL SESSION AUTHORIZATION controlpyme_runtime");
    if (workspaceId !== null) {
      await client.query(`SELECT set_config('app.workspace_id', $1, true)`, [workspaceId]);
    }
    const value = await fn(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The transaction is already aborted.
    }
    throw error;
  }
}
