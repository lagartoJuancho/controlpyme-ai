/**
 * A sale proposal is not a sale. Confirming the current version creates the
 * receivable; rejecting it does not. PostgreSQL 18, controlpyme_runtime.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveHarnessConnectionString } from "./connection.js";
import { registerCompany, registerParty } from "./master-data.js";
import {
  confirmSaleProposal,
  correctSaleProposal,
  listPendingSaleProposals,
  rejectSaleProposal,
  SaleProposalError,
  submitSaleProposal,
  type SaleProposalSubmission,
} from "./sale-proposal.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("sale proposal (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const sellerUser = randomUUID();
  const otherSellerUser = randomUUID();
  const adminUser = randomUUID();
  const customerPartyId = randomUUID();
  const sellerPartyId = randomUUID();
  const otherSellerPartyId = randomUUID();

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
        sellerUser,
        `wos-${sellerUser}`,
        `${sellerUser}@example.com`,
        otherSellerUser,
        `wos-${otherSellerUser}`,
        `${otherSellerUser}@example.com`,
        adminUser,
        `wos-${adminUser}`,
        `${adminUser}@example.com`,
      ],
    );
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status)
       VALUES ($1, $2, 'SELLER', 'ACTIVE'), ($1, $3, 'SELLER', 'ACTIVE'), ($1, $4, 'ADMIN', 'ACTIVE')`,
      [workspaceA, sellerUser, otherSellerUser, adminUser],
    );
    await registerCompany(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "company",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      legalName: "Taller Norte SRL",
    });
    await registerParty(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "customer",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      partyId: customerPartyId,
      displayName: "Cliente Norte",
      customer: true,
      seller: false,
    });
    await registerParty(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "seller",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      partyId: sellerPartyId,
      displayName: "Vendedora Norte",
      customer: false,
      seller: true,
      sellerUserId: sellerUser,
    });
    await registerParty(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "other-seller",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      partyId: otherSellerPartyId,
      displayName: "Otro vendedor",
      customer: false,
      seller: true,
      sellerUserId: otherSellerUser,
    });
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
    await pool.query(
      `DELETE FROM sales.sale_proposal_version WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM sales.sale_proposal WHERE workspace_id = ANY($1::uuid[])`, [ids]);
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
      [sellerUser, otherSellerUser, adminUser],
    ]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
  });

  it("keeps the proposal out of receivables until an admin confirms the current version", async () => {
    const proposalId = randomUUID();
    const submitted = await submitSaleProposal(
      runtime,
      proposalInput(workspaceA, sellerUser, "submit", proposalId, customerPartyId, sellerPartyId),
    );
    expect(submitted.result).toMatchObject({
      status: "pending_review",
      currentVersion: 1,
      confirmedSaleId: null,
      netAmountMinor: "100000",
    });
    expect(await count(pool, "sale", workspaceA)).toBe(0);
    expect(await count(pool, "receivable", workspaceA)).toBe(0);

    await expect(
      submitSaleProposal(
        runtime,
        proposalInput(
          workspaceA,
          sellerUser,
          "other-seller",
          randomUUID(),
          customerPartyId,
          otherSellerPartyId,
        ),
      ),
    ).rejects.toBeInstanceOf(SaleProposalError);
    await expect(
      confirmSaleProposal(runtime, {
        ...proposalInput(
          workspaceA,
          sellerUser,
          "seller-confirm",
          proposalId,
          customerPartyId,
          sellerPartyId,
        ),
        expectedVersion: 1,
      }),
    ).rejects.toBeInstanceOf(SaleProposalError);

    const corrected = await correctSaleProposal(runtime, {
      ...proposalInput(
        workspaceA,
        adminUser,
        "correct",
        proposalId,
        customerPartyId,
        sellerPartyId,
        "250000",
      ),
      expectedVersion: 1,
      description: "Mesada corregida",
    });
    expect(corrected.result).toMatchObject({
      status: "pending_review",
      currentVersion: 2,
      netAmountMinor: "250000",
      confirmedSaleId: null,
    });
    expect(await count(pool, "sale_proposal_version", workspaceA)).toBe(2);

    await expect(
      confirmSaleProposal(runtime, {
        ...proposalInput(
          workspaceA,
          adminUser,
          "stale",
          proposalId,
          customerPartyId,
          sellerPartyId,
        ),
        expectedVersion: 1,
      }),
    ).rejects.toBeInstanceOf(SaleProposalError);
    expect(await count(pool, "sale", workspaceA)).toBe(0);

    const confirmed = await confirmSaleProposal(runtime, {
      ...proposalInput(
        workspaceA,
        adminUser,
        "confirm",
        proposalId,
        customerPartyId,
        sellerPartyId,
      ),
      expectedVersion: 2,
    });
    expect(confirmed.result.proposal.status).toBe("corrected_and_accepted");
    expect(confirmed.result.sale).toMatchObject({
      netAmountMinor: "250000",
      vatAmountMinor: "52500",
      totalAmountMinor: "302500",
      billingStatus: "pending_invoice",
      cashMoved: false,
      commissionRateSnapshot: "0",
      commissionGenerated: false,
      commissionAmountMinor: "0",
    });
    expect(await count(pool, "receivable", workspaceA)).toBe(1);
    expect(await count(pool, "sale", workspaceA)).toBe(1);

    const pendingId = randomUUID();
    await submitSaleProposal(
      runtime,
      proposalInput(
        workspaceA,
        otherSellerUser,
        "pending",
        pendingId,
        customerPartyId,
        otherSellerPartyId,
      ),
    );
    const sellerList = await listPendingSaleProposals(runtime, workspaceA, sellerUser);
    expect(sellerList).toEqual([]);
    const adminList = await listPendingSaleProposals(runtime, workspaceA, adminUser);
    expect(adminList.map((item) => item.proposalId)).toEqual([pendingId]);

    const rejected = await rejectSaleProposal(runtime, {
      ...proposalInput(
        workspaceA,
        adminUser,
        "reject",
        pendingId,
        customerPartyId,
        otherSellerPartyId,
      ),
      expectedVersion: 1,
    });
    expect(rejected.result).toMatchObject({ status: "rejected", confirmedSaleId: null });
    expect(await count(pool, "sale", workspaceA)).toBe(1);
    expect(await listPendingSaleProposals(runtime, workspaceA, adminUser)).toEqual([]);

    const client = await pool.connect();
    try {
      const hidden = await asRuntime(client, null, async (queryClient) => {
        const rows = await queryClient.query(`SELECT 1 FROM sales.sale_proposal`);
        return rows.rowCount ?? 0;
      });
      expect(hidden).toBe(0);
      await expect(
        asRuntime(client, workspaceA, (queryClient) =>
          queryClient.query(
            `INSERT INTO sales.sale_proposal (
               workspace_id, id, status, current_version, created_by_user_id
             ) VALUES ($1, $2, 'pending_review', 1, $3)`,
            [workspaceB, randomUUID(), adminUser],
          ),
        ),
      ).rejects.toThrow(/row-level security/i);
    } finally {
      client.release();
    }
  });
});

function proposalInput(
  workspaceId: string,
  actorId: string,
  idempotencyKey: string,
  proposalId: string,
  customerPartyId: string,
  sellerPartyId: string,
  netAmountMinor = "100000",
): SaleProposalSubmission {
  return {
    workspaceId,
    actorId,
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    proposalId,
    customerPartyId,
    sellerPartyId,
    description: "Mesada",
    saleDate: "2026-12-01",
    dueDate: "2026-12-31",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor,
  };
}

async function count(pool: pg.Pool, table: string, workspaceId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM sales.${table} WHERE workspace_id = $1`,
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
