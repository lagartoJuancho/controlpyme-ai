/**
 * EP-14-013 partner treasury against PostgreSQL 18.
 * Commands run as controlpyme_runtime inside TenantDbContext.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IdempotencyConflictError } from "./command-runtime.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { readAccountBalance, readConsolidatedCash } from "./collection.js";
import { openFinancialAccount, registerCompany, registerParty } from "./master-data.js";
import {
  recordAccountTransfer,
  recordOpeningBalance,
  listPartnerWithdrawals,
  recordPartnerWithdrawal,
  TreasuryPositionError,
  type AccountTransferRecording,
  type OpeningBalanceRecording,
  type PartnerWithdrawalRecording,
} from "./treasury-position.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("partner treasury (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminUser = randomUUID();
  const operatorUser = randomUUID();
  const sellerUser = randomUUID();
  const partnerPartyId = randomUUID();
  const cashAccountId = randomUUID();
  const bankAccountId = randomUUID();
  const excludedBankId = randomUUID();
  const canjeAccountId = randomUUID();

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    runtime = runtimePool(pool);
    await pool.query(
      `INSERT INTO access.workspace (id, name, workos_organization_id) VALUES ($1, 'Taller A', $2), ($3, 'Taller B', $4)`,
      [workspaceA, `org-${workspaceA}`, workspaceB, `org-${workspaceB}`],
    );
    await pool.query(
      `INSERT INTO access."user" (id, workos_user_id, email)
       VALUES ($1, $2, $3), ($4, $5, $6), ($7, $8, $9)`,
      [
        adminUser,
        `wos-${adminUser}`,
        `${adminUser}@example.com`,
        operatorUser,
        `wos-${operatorUser}`,
        `${operatorUser}@example.com`,
        sellerUser,
        `wos-${sellerUser}`,
        `${sellerUser}@example.com`,
      ],
    );
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status)
       VALUES ($1, $2, 'ADMIN', 'ACTIVE'), ($1, $3, 'OPERATOR', 'ACTIVE'),
              ($1, $4, 'SELLER', 'ACTIVE'), ($5, $2, 'ADMIN', 'ACTIVE')`,
      [workspaceA, adminUser, operatorUser, sellerUser, workspaceB],
    );
    await registerCompany(
      runtime,
      identity(workspaceA, adminUser, "company", { legalName: "Taller Norte SRL" }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "partner", {
        partyId: partnerPartyId,
        displayName: "Socio Norte",
        customer: false,
        seller: false,
        partner: true,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "cash", {
        accountId: cashAccountId,
        name: "Efectivo",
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
        name: "Banco",
        kind: "bank",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "excluded", {
        accountId: excludedBankId,
        name: "Banco excluido",
        kind: "bank",
        currency: "ARS",
        includedInCash: false,
        movesCash: true,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "canje", {
        accountId: canjeAccountId,
        name: "Canje",
        kind: "canje",
        currency: "ARS",
        includedInCash: false,
        movesCash: false,
      }),
    );
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
    await pool.query(
      `DELETE FROM treasury.cash_position_movement WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM treasury.opening_balance WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(
      `DELETE FROM treasury.partner_withdrawal WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM treasury.account_transfer WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM parties.partner WHERE workspace_id = ANY($1::uuid[])`, [ids]);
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
      [adminUser, operatorUser, sellerUser],
    ]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
  });

  it("loads openings, transfers cash, and withdraws without creating an expense", async () => {
    const cashOpening = await recordOpeningBalance(
      runtime,
      opening(workspaceA, adminUser, "open-cash", cashAccountId, "100000", "arqueo de caja"),
    );
    expect(cashOpening.result.countedAsPeriodIncome).toBe(false);
    const excludedOpening = await recordOpeningBalance(
      runtime,
      opening(workspaceA, adminUser, "open-excluded", excludedBankId, "50000", "extracto"),
    );
    expect(excludedOpening.result.countedAsPeriodIncome).toBe(false);
    expect(await readAccountBalance(runtime, workspaceA, cashAccountId)).toBe("100000");
    expect(await readAccountBalance(runtime, workspaceA, excludedBankId)).toBe("50000");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("100000");
    await expect(
      recordOpeningBalance(
        runtime,
        opening(workspaceA, adminUser, "open-cash-again", cashAccountId, "1", "otro arqueo"),
      ),
    ).rejects.toBeInstanceOf(TreasuryPositionError);

    await expect(
      recordPartnerWithdrawal(
        runtime,
        withdrawal(workspaceA, sellerUser, "seller", partnerPartyId, cashAccountId, "1000"),
      ),
    ).rejects.toBeInstanceOf(TreasuryPositionError);
    await expect(
      recordAccountTransfer(
        runtime,
        transfer(workspaceA, adminUser, "canje", cashAccountId, canjeAccountId, "1000"),
      ),
    ).rejects.toBeInstanceOf(TreasuryPositionError);

    const internalInput = transfer(
      workspaceA,
      adminUser,
      "internal",
      cashAccountId,
      bankAccountId,
      "20000",
    );
    const internal = await recordAccountTransfer(runtime, internalInput);
    expect(internal.result.consolidatedUnchanged).toBe(true);
    expect(internal.result.expenseGenerated).toBe(false);
    const replayed = await recordAccountTransfer(runtime, internalInput);
    expect(replayed).toEqual({ ...internal, replayed: true });
    await expect(
      recordAccountTransfer(runtime, {
        ...internalInput,
        commandId: randomUUID(),
        amountMinor: "1000",
      }),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);
    expect(await readAccountBalance(runtime, workspaceA, cashAccountId)).toBe("80000");
    expect(await readAccountBalance(runtime, workspaceA, bankAccountId)).toBe("20000");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("100000");

    const crossing = await recordAccountTransfer(
      runtime,
      transfer(workspaceA, operatorUser, "crossing", bankAccountId, excludedBankId, "10000"),
    );
    expect(crossing.result.consolidatedUnchanged).toBe(false);
    expect(await readAccountBalance(runtime, workspaceA, bankAccountId)).toBe("10000");
    expect(await readAccountBalance(runtime, workspaceA, excludedBankId)).toBe("60000");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("90000");

    const taken = await recordPartnerWithdrawal(
      runtime,
      withdrawal(workspaceA, adminUser, "taken", partnerPartyId, cashAccountId, "15000"),
    );
    expect(taken.result).toMatchObject({
      cashMoved: true,
      expenseGenerated: false,
      payableCreated: false,
      amountMinor: "15000",
    });
    expect(await readAccountBalance(runtime, workspaceA, cashAccountId)).toBe("65000");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("75000");
    const expenses = await pool.query(`SELECT to_regclass('expenses.expense') AS name`);
    expect(expenses.rows[0]?.name).toBe("expenses.expense");
    expect(await count(pool, "expenses.expense", workspaceA)).toBe(0);
    expect(await count(pool, "treasury.cash_position_movement", workspaceA)).toBe(7);
  });

  it("lets an operator store the opening date that was submitted", async () => {
    const accountId = randomUUID();
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "operator-account", {
        accountId,
        name: "Caja operador",
        kind: "cash",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
      }),
    );
    const recorded = await recordOpeningBalance(runtime, {
      ...opening(
        workspaceA,
        operatorUser,
        "operator-open",
        accountId,
        "25000",
        "arqueo del operador",
      ),
      balanceDate: "2026-11-15",
    });
    expect(recorded.result.balanceDate).toBe("2026-11-15");
    expect(recorded.result.countedAsPeriodIncome).toBe(false);
    expect(await readAccountBalance(runtime, workspaceA, accountId)).toBe("25000");
  });

  it("hides another workspace from the runtime role", async () => {
    const client = await pool.connect();
    try {
      const visible = await asRuntime(client, workspaceA, async (query) => {
        const openings = await query.query(`SELECT 1 FROM treasury.opening_balance`);
        const transfers = await query.query(`SELECT 1 FROM treasury.account_transfer`);
        const withdrawals = await query.query(`SELECT 1 FROM treasury.partner_withdrawal`);
        return (openings.rowCount ?? 0) + (transfers.rowCount ?? 0) + (withdrawals.rowCount ?? 0);
      });
      expect(visible).toBe(6);
      const hidden = await asRuntime(client, null, async (query) => {
        const openings = await query.query(`SELECT 1 FROM treasury.opening_balance`);
        const movements = await query.query(`SELECT 1 FROM treasury.cash_position_movement`);
        return (openings.rowCount ?? 0) + (movements.rowCount ?? 0);
      });
      expect(hidden).toBe(0);
      const accountB = randomUUID();
      await pool.query(
        `INSERT INTO treasury.financial_account (
           workspace_id, id, name, kind, currency, included_in_cash, moves_cash
         ) VALUES ($1, $2, 'Caja B', 'cash', 'ARS', true, true)`,
        [workspaceB, accountB],
      );
      await expect(
        asRuntime(client, workspaceA, (query) =>
          query.query(
            `INSERT INTO treasury.opening_balance (
               workspace_id, id, financial_account_id, currency, amount_minor, balance_date, provenance
             ) VALUES ($1, $2, $3, 'ARS', 100, '2026-12-01', 'ajeno')`,
            [workspaceB, randomUUID(), accountB],
          ),
        ),
      ).rejects.toThrow(/row-level security/i);
    } finally {
      client.release();
    }
  });

  it("stores the blue-dollar snapshot and replays it", async () => {
    const quoted = withdrawal(
      workspaceA,
      adminUser,
      "blue",
      partnerPartyId,
      cashAccountId,
      "1450000",
    );
    const withRate = { ...quoted, blueRateArsPerUsd: "1450.50" };
    const recorded = await recordPartnerWithdrawal(runtime, withRate);
    expect(recorded.result).toMatchObject({
      amountMinor: "1450000",
      blueRateArsPerUsd: "1450.50",
      usdAmountMinor: "1000",
      cashMoved: true,
      expenseGenerated: false,
      payableCreated: false,
    });
    const replayed = await recordPartnerWithdrawal(runtime, withRate);
    expect(replayed).toEqual({ ...recorded, replayed: true });
    await expect(
      recordPartnerWithdrawal(runtime, {
        ...withRate,
        commandId: randomUUID(),
        blueRateArsPerUsd: "1500",
      }),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);
    const plain = await recordPartnerWithdrawal(
      runtime,
      withdrawal(workspaceA, operatorUser, "plain", partnerPartyId, bankAccountId, "5000"),
    );
    expect(plain.result.blueRateArsPerUsd).toBeNull();
    expect(plain.result.usdAmountMinor).toBeNull();
    const listed = await listPartnerWithdrawals(runtime, workspaceA);
    const saved = listed.find((row) => row.withdrawalId === recorded.result.withdrawalId);
    expect(saved).toMatchObject({ blueRateArsPerUsd: "1450.50", usdAmountMinor: "1000" });
    const cash = await pool.query<{ amount_minor: string }>(
      `SELECT amount_minor::text AS amount_minor
       FROM treasury.cash_position_movement
       WHERE workspace_id = $1 AND partner_withdrawal_id = $2`,
      [workspaceA, recorded.result.withdrawalId],
    );
    expect(cash.rows[0]?.amount_minor).toBe("1450000");
  });
});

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

function opening(
  workspaceId: string,
  actorId: string,
  idempotencyKey: string,
  financialAccountId: string,
  amountMinor: string,
  provenance: string,
): OpeningBalanceRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    openingBalanceId: randomUUID(),
    financialAccountId,
    amountMinor,
    balanceDate: "2026-12-01",
    currency: "ARS",
    provenance,
  };
}

function withdrawal(
  workspaceId: string,
  actorId: string,
  idempotencyKey: string,
  partnerPartyId: string,
  financialAccountId: string,
  amountMinor: string,
): PartnerWithdrawalRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    withdrawalId: randomUUID(),
    partnerPartyId,
    financialAccountId,
    amountMinor,
    withdrawalDate: "2026-12-09",
    currency: "ARS",
  };
}

function transfer(
  workspaceId: string,
  actorId: string,
  idempotencyKey: string,
  sourceAccountId: string,
  destinationAccountId: string,
  amountMinor: string,
): AccountTransferRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    transferId: randomUUID(),
    sourceAccountId,
    destinationAccountId,
    amountMinor,
    transferDate: "2026-12-09",
    currency: "ARS",
  };
}

async function count(pool: pg.Pool, table: string, workspaceId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM ${table} WHERE workspace_id = $1`,
    [workspaceId],
  );
  return Number(result.rows[0]?.count ?? 0);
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
