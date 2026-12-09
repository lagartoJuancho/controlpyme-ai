/**
 * EP-14-008 master data against PostgreSQL 18.
 * Commands run as controlpyme_runtime inside TenantDbContext.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IdempotencyConflictError } from "./command-runtime.js";
import { resolveHarnessConnectionString } from "./connection.js";
import {
  MasterDataError,
  openFinancialAccount,
  readSellerAssociation,
  registerCompany,
  registerParty,
  type CompanyRegistration,
  type FinancialAccountOpening,
  type PartyRegistration,
} from "./master-data.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("master data (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const sellerUser = randomUUID();
  const adminUser = randomUUID();

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    runtime = runtimePool(pool);
    await pool.query(
      `INSERT INTO access.workspace (id, name, workos_organization_id) VALUES ($1, 'Taller A', $2), ($3, 'Taller B', $4)`,
      [workspaceA, `org-${workspaceA}`, workspaceB, `org-${workspaceB}`],
    );
    await pool.query(
      `INSERT INTO access."user" (id, workos_user_id, email) VALUES ($1, $2, $3), ($4, $5, $6)`,
      [
        sellerUser,
        `wos-${sellerUser}`,
        `${sellerUser}@example.com`,
        adminUser,
        `wos-${adminUser}`,
        `${adminUser}@example.com`,
      ],
    );
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status)
       VALUES ($1, $2, 'SELLER', 'ACTIVE'), ($1, $3, 'ADMIN', 'ACTIVE')`,
      [workspaceA, sellerUser, adminUser],
    );
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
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
      [sellerUser, adminUser],
    ]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
  });

  it("stores the documented company profile once and replays it", async () => {
    const input = company(workspaceA, "key-company", "Taller Norte SRL");
    const created = await registerCompany(runtime, input);
    const replayed = await registerCompany(runtime, input);
    expect(created.replayed).toBe(false);
    expect(replayed).toEqual({ ...created, replayed: true });
    expect(created.result).toMatchObject({
      legalForm: "srl",
      taxCondition: "responsable_inscripto",
      salesVatRate: "0.21",
      issuesInvoiceA: true,
      issuesInvoiceB: true,
      receivesInvoiceType: "C",
      supplierVatComputable: false,
    });

    await expect(
      registerCompany(runtime, { ...input, commandId: randomUUID(), legalName: "Otra SRL" }),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);

    const stored = await pool.query<{
      sales_vat_rate: string;
      receives_invoice_type: string;
      supplier_vat_computable: boolean;
    }>(
      `SELECT sales_vat_rate::text, receives_invoice_type, supplier_vat_computable
       FROM organization.company WHERE workspace_id = $1`,
      [workspaceA],
    );
    expect(stored.rows).toEqual([
      { sales_vat_rate: "0.21", receives_invoice_type: "C", supplier_vat_computable: false },
    ]);
    const effects = await pool.query<{ audits: string; outbox: string }>(
      `SELECT
         (SELECT COUNT(*) FROM audit.command_audit_event WHERE workspace_id = $1 AND action = 'organization.company.register')::text AS audits,
         (SELECT COUNT(*) FROM system.outbox_message WHERE workspace_id = $1 AND message_type = 'organization.company.registered')::text AS outbox`,
      [workspaceA],
    );
    expect(effects.rows[0]).toEqual({ audits: "1", outbox: "1" });
  });

  it("registers a customer and a seller linked only to an active seller membership", async () => {
    const sellerParty = randomUUID();
    const created = await registerParty(
      runtime,
      party(workspaceA, "key-seller", {
        partyId: sellerParty,
        displayName: "Ana Vendedora",
        taxId: "20123456789",
        customer: true,
        seller: true,
        sellerUserId: sellerUser,
      }),
    );
    expect(created.result).toMatchObject({
      partyId: sellerParty,
      customer: true,
      seller: true,
      sellerUserId: sellerUser,
    });

    const client = await pool.connect();
    try {
      const scope = await asRuntime(client, workspaceA, (query) =>
        readSellerAssociation(query, workspaceA, sellerUser),
      );
      expect(scope).toEqual({ outcome: "resolved", sellerId: sellerParty });
    } finally {
      client.release();
    }

    await expect(
      registerParty(
        runtime,
        party(workspaceA, "key-second-seller", {
          partyId: randomUUID(),
          displayName: "Otro",
          customer: false,
          seller: true,
          sellerUserId: sellerUser,
        }),
      ),
    ).rejects.toThrow(/duplicate key|unique/i);
    const sellers = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM parties.seller WHERE workspace_id = $1 AND user_id = $2`,
      [workspaceA, sellerUser],
    );
    expect(sellers.rows[0]?.count).toBe("1");

    const adminParty = randomUUID();
    await expect(
      registerParty(
        runtime,
        party(workspaceA, "key-admin-seller", {
          partyId: adminParty,
          displayName: "Admin",
          customer: false,
          seller: true,
          sellerUserId: adminUser,
        }),
      ),
    ).rejects.toBeInstanceOf(MasterDataError);
    const leaked = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM parties.party WHERE id = $1`,
      [adminParty],
    );
    expect(leaked.rows[0]?.count).toBe("0");
  });

  it("opens bank and cash accounts, and canje without cash", async () => {
    const bank = await openFinancialAccount(
      runtime,
      account(workspaceA, "key-bank", {
        accountId: randomUUID(),
        name: "Banco Nación",
        kind: "bank",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
      }),
    );
    const cash = await openFinancialAccount(
      runtime,
      account(workspaceA, "key-cash", {
        accountId: randomUUID(),
        name: "Efectivo local",
        kind: "cash",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
      }),
    );
    const canje = await openFinancialAccount(
      runtime,
      account(workspaceA, "key-canje", {
        accountId: randomUUID(),
        name: "Canje",
        kind: "canje",
        currency: "ARS",
        includedInCash: false,
        movesCash: false,
      }),
    );
    expect([bank.result.kind, cash.result.kind, canje.result.kind]).toEqual([
      "bank",
      "cash",
      "canje",
    ]);
    expect(canje.result).toMatchObject({ includedInCash: false, movesCash: false });

    const secondBank = await openFinancialAccount(
      runtime,
      account(workspaceA, "key-bank-2", {
        accountId: randomUUID(),
        name: "Banco Provincia",
        kind: "bank",
        currency: "ARS",
        includedInCash: false,
        movesCash: true,
      }),
    );
    expect(secondBank.result.includedInCash).toBe(false);
    expect(secondBank.result.movesCash).toBe(true);

    const rows = await pool.query<{ kind: string; included_in_cash: boolean; moves_cash: boolean }>(
      `SELECT kind, included_in_cash, moves_cash
       FROM treasury.financial_account WHERE workspace_id = $1 ORDER BY name`,
      [workspaceA],
    );
    expect(rows.rows).toEqual([
      { kind: "bank", included_in_cash: true, moves_cash: true },
      { kind: "bank", included_in_cash: false, moves_cash: true },
      { kind: "canje", included_in_cash: false, moves_cash: false },
      { kind: "cash", included_in_cash: true, moves_cash: true },
    ]);
  });

  it("hides another workspace from the runtime role", async () => {
    const client = await pool.connect();
    try {
      const visible = await asRuntime(client, workspaceA, async (query) => {
        const parties = await query.query<{ workspace_id: string }>(
          `SELECT workspace_id::text FROM parties.party`,
        );
        const accounts = await query.query(`SELECT 1 FROM treasury.financial_account`);
        const companies = await query.query(`SELECT 1 FROM organization.company`);
        return {
          workspaces: parties.rows.map((row) => row.workspace_id),
          accounts: accounts.rowCount ?? 0,
          companies: companies.rowCount ?? 0,
        };
      });
      expect(new Set(visible.workspaces)).toEqual(new Set([workspaceA]));
      expect(visible.accounts).toBeGreaterThan(0);
      expect(visible.companies).toBe(1);

      const hidden = await asRuntime(client, null, async (query) => {
        const parties = await query.query(`SELECT 1 FROM parties.party`);
        const accounts = await query.query(`SELECT 1 FROM treasury.financial_account`);
        const sellers = await query.query(`SELECT 1 FROM parties.seller`);
        const companies = await query.query(`SELECT 1 FROM organization.company`);
        return (
          (parties.rowCount ?? 0) +
          (accounts.rowCount ?? 0) +
          (sellers.rowCount ?? 0) +
          (companies.rowCount ?? 0)
        );
      });
      expect(hidden).toBe(0);

      await expect(
        asRuntime(client, workspaceA, (query) =>
          query.query(
            `INSERT INTO parties.party (workspace_id, id, display_name) VALUES ($1, $2, 'ajena')`,
            [workspaceB, randomUUID()],
          ),
        ),
      ).rejects.toThrow(/row-level security/i);
    } finally {
      client.release();
    }
  });
});

function company(
  workspaceId: string,
  idempotencyKey: string,
  legalName: string,
): CompanyRegistration {
  return {
    workspaceId,
    actorId: "actor-1",
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    legalName,
  };
}

function party(
  workspaceId: string,
  idempotencyKey: string,
  fields: Omit<PartyRegistration, keyof CompanyRegistration | "legalName"> & {
    partyId: string;
    displayName: string;
    customer: boolean;
    seller: boolean;
  },
): PartyRegistration {
  return {
    workspaceId,
    actorId: "actor-1",
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    ...fields,
  };
}

function account(
  workspaceId: string,
  idempotencyKey: string,
  fields: Omit<
    FinancialAccountOpening,
    "workspaceId" | "actorId" | "idempotencyKey" | "commandId" | "correlationId"
  >,
): FinancialAccountOpening {
  return {
    workspaceId,
    actorId: "actor-1",
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    ...fields,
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
