/**
 * Operational dashboard against PostgreSQL 18.
 * Commands and the projection run as controlpyme_runtime inside TenantDbContext.
 */
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recordCollection, type CollectionRecording } from "./collection.js";
import { confirmSale } from "./confirmed-sale.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { readOperationalDashboard } from "./dashboard.js";
import { discardDocumentReview, receiveDocument } from "./document-intake.js";
import { confirmExpense } from "./expense.js";
import { openFinancialAccount, registerCompany, registerParty } from "./master-data.js";
import { recordPayment } from "./payment.js";
import { submitSaleProposal } from "./sale-proposal.js";
import { LocalDiskBlobStore } from "./storage.js";
import {
  recordAccountTransfer,
  recordOpeningBalance,
  recordPartnerWithdrawal,
} from "./treasury-position.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("operational dashboard (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  let storageDir = "";
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const sellerUser = randomUUID();
  const otherSellerUser = randomUUID();
  const adminUser = randomUUID();
  const customerPartyId = randomUUID();
  const sellerPartyId = randomUUID();
  const otherSellerPartyId = randomUUID();
  const supplierPartyId = randomUUID();
  const partnerPartyId = randomUUID();
  const cashAccountId = randomUUID();
  const bankAccountId = randomUUID();
  const canjeAccountId = randomUUID();
  const novemberSaleId = randomUUID();
  const ownSaleId = randomUUID();
  const otherSaleId = randomUUID();

  beforeAll(async () => {
    storageDir = await mkdtemp(join(tmpdir(), "cpy-dashboard-"));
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
       VALUES ($1, $2, 'SELLER', 'ACTIVE'), ($1, $3, 'SELLER', 'ACTIVE'),
              ($1, $4, 'ADMIN', 'ACTIVE'), ($5, $4, 'ADMIN', 'ACTIVE')`,
      [workspaceA, sellerUser, otherSellerUser, adminUser, workspaceB],
    );
    const storage = new LocalDiskBlobStore(storageDir);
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
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "supplier", {
        partyId: supplierPartyId,
        displayName: "Proveedor Norte",
        customer: false,
        seller: false,
        supplier: true,
      }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "partner", {
        partyId: partnerPartyId,
        displayName: "Socia Norte",
        customer: false,
        seller: false,
        partner: true,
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
        name: "Banco reservado",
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
    await recordOpeningBalance(
      runtime,
      identity(workspaceA, adminUser, "open-cash", {
        openingBalanceId: randomUUID(),
        financialAccountId: cashAccountId,
        amountMinor: "100000",
        balanceDate: "2026-11-15",
        currency: "ARS",
        provenance: "extracto inicial",
      }),
    );
    await recordOpeningBalance(
      runtime,
      identity(workspaceA, adminUser, "open-bank", {
        openingBalanceId: randomUUID(),
        financialAccountId: bankAccountId,
        amountMinor: "40000",
        balanceDate: "2026-11-15",
        currency: "ARS",
        provenance: "extracto inicial",
      }),
    );
    await confirmSale(
      runtime,
      sale(
        workspaceA,
        adminUser,
        customerPartyId,
        sellerPartyId,
        novemberSaleId,
        "2026-11-30",
        "50000",
      ),
    );
    await confirmSale(
      runtime,
      sale(
        workspaceA,
        adminUser,
        customerPartyId,
        sellerPartyId,
        ownSaleId,
        "2026-12-01",
        "100000",
      ),
    );
    await confirmSale(
      runtime,
      sale(
        workspaceA,
        adminUser,
        customerPartyId,
        otherSellerPartyId,
        otherSaleId,
        "2026-12-02",
        "200000",
      ),
    );
    await recordCollection(
      runtime,
      collection(workspaceA, adminUser, customerPartyId, cashAccountId, "80000", "2026-12-05", [
        { saleId: ownSaleId, amountMinor: "50000" },
      ]),
    );
    await recordCollection(
      runtime,
      collection(workspaceA, adminUser, customerPartyId, cashAccountId, "10000", "2026-12-10", [
        { saleId: novemberSaleId, amountMinor: "10000" },
      ]),
    );
    const expenseA = randomUUID();
    await confirmExpense(
      runtime,
      identity(workspaceA, adminUser, "expense-a", {
        expenseId: expenseA,
        supplierPartyId,
        description: "Repuesto A",
        expenseDate: "2026-12-03",
        dueDate: "2026-12-20",
        expectedPaymentDate: "2026-12-20",
        currency: "ARS",
        invoiceKind: "A",
        netAmountMinor: "10000",
        vatAmountMinor: "2100",
      }),
    );
    await confirmExpense(
      runtime,
      identity(workspaceA, adminUser, "expense-c", {
        expenseId: randomUUID(),
        supplierPartyId,
        description: "Ticket C",
        expenseDate: "2026-12-04",
        dueDate: "2026-12-20",
        expectedPaymentDate: "2026-12-20",
        currency: "ARS",
        invoiceKind: "C",
        totalAmountMinor: "8000",
      }),
    );
    await recordPayment(
      runtime,
      identity(workspaceA, adminUser, "payment", {
        paymentId: randomUUID(),
        supplierPartyId,
        financialAccountId: cashAccountId,
        amountMinor: "5000",
        paymentDate: "2026-12-06",
        currency: "ARS",
        allocations: [{ expenseId: expenseA, amountMinor: "5000" }],
      }),
    );
    await recordPartnerWithdrawal(
      runtime,
      identity(workspaceA, adminUser, "withdrawal", {
        withdrawalId: randomUUID(),
        partnerPartyId,
        financialAccountId: cashAccountId,
        amountMinor: "20000",
        withdrawalDate: "2026-12-07",
        currency: "ARS",
      }),
    );
    await recordAccountTransfer(
      runtime,
      identity(workspaceA, adminUser, "transfer", {
        transferId: randomUUID(),
        sourceAccountId: cashAccountId,
        destinationAccountId: bankAccountId,
        amountMinor: "15000",
        transferDate: "2026-12-08",
        currency: "ARS",
      }),
    );
    const pending = await receiveDocument(runtime, {
      ...identity(workspaceA, adminUser, "doc-pending", {
        documentId: randomUUID(),
        blobId: randomUUID(),
      }),
      originalFilename: "suelto.pdf",
      declaredMediaType: "application/pdf",
      classification: "invoice",
      bytes: new Uint8Array(Buffer.from("%PDF-1.4\nsuelto\n%%EOF\n")),
      storage,
    });
    const discarded = await receiveDocument(runtime, {
      ...identity(workspaceA, adminUser, "doc-discarded", {
        documentId: randomUUID(),
        blobId: randomUUID(),
      }),
      originalFilename: "descartado.pdf",
      declaredMediaType: "application/pdf",
      classification: "ticket",
      bytes: new Uint8Array(Buffer.from("%PDF-1.4\ndescartado\n%%EOF\n")),
      storage,
    });
    const discardedReviewId = discarded.result.reviewItemId;
    if (pending.result.reviewItemId === null || discardedReviewId === null) {
      throw new Error("missing review");
    }
    await discardDocumentReview(
      runtime,
      identity(workspaceA, adminUser, "discard", { reviewItemId: discardedReviewId }),
    );
    await submitSaleProposal(
      runtime,
      identity(workspaceA, sellerUser, "proposal", {
        proposalId: randomUUID(),
        customerPartyId,
        sellerPartyId,
        description: "Borrador",
        saleDate: "2026-12-09",
        dueDate: "2026-12-31",
        expectedCashDate: "2026-12-20",
        currency: "ARS",
        netAmountMinor: "40000",
      }),
    );
  }, 60_000);

  afterAll(async () => {
    if (pool !== undefined) {
      const ids = [workspaceA, workspaceB];
      for (const table of [
        "documents.review_item",
        "documents.document_sale_link",
        "documents.document_expense_link",
        "documents.document_collection_link",
        "documents.document_payment_link",
        "documents.document_extraction",
        "documents.document",
        "documents.stored_blob",
        "reconciliation.payment_expense_allocation",
        "reconciliation.collection_sale_allocation",
        "treasury.commission_cash_movement",
        "commissions.commission_payment",
        "commissions.sale_commission",
        "treasury.cash_movement",
        "treasury.cash_position_movement",
        "treasury.payment",
        "treasury.collection",
        "treasury.partner_withdrawal",
        "treasury.account_transfer",
        "treasury.opening_balance",
        "expenses.payable",
        "expenses.expense",
        "sales.sale_proposal_version",
        "sales.sale_proposal",
        "sales.receivable",
        "sales.sale",
        "parties.supplier",
        "parties.seller",
        "parties.customer",
        "parties.partner",
        "parties.party",
        "treasury.financial_account",
        "organization.company",
        "system.outbox_message",
        "system.idempotency_record",
        "audit.command_audit_event",
      ]) {
        await pool.query(`DELETE FROM ${table} WHERE workspace_id = ANY($1::uuid[])`, [ids]);
      }
      await pool.query(`DELETE FROM access.membership WHERE workspace_id = ANY($1::uuid[])`, [ids]);
      await pool.query(`DELETE FROM access."user" WHERE id = ANY($1::uuid[])`, [
        [sellerUser, otherSellerUser, adminUser],
      ]);
      await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
      await pool.end();
    }
    if (storageDir !== "") {
      await rm(storageDir, { recursive: true, force: true });
    }
  });

  it("sums the official rows for the month and cuts the position at the end date", async () => {
    const month = await readOperationalDashboard(runtime, {
      workspaceId: workspaceA,
      from: "2026-12-01",
      to: "2026-12-31",
      sellerPartyId: null,
    });
    expect(month).toMatchObject({
      scope: "workspace",
      sales: {
        netAmountMinor: "300000",
        vatAmountMinor: "63000",
        totalAmountMinor: "363000",
        invoiced: false,
      },
      collectedAmountMinor: "90000",
      receivableOpenAmountMinor: "363500",
      commissions: { accruedAmountMinor: "0", paidAmountMinor: "0", pendingAmountMinor: "0" },
      checksInPortfolioAmountMinor: "0",
      withholdingsAmountMinor: "0",
      economicExpenseAmountMinor: "18000",
      paidAmountMinor: "5000",
      payableOpenAmountMinor: "15100",
      cashIncludedAmountMinor: "150000",
      estimatedVat: {
        basis: "uninvoiced_sales",
        debitAmountMinor: "63000",
        creditAmountMinor: "2100",
        netAmountMinor: "60900",
      },
      partnerWithdrawalsAmountMinor: "20000",
      partnerWithdrawalsUsdAmountMinor: "0",
      partnerWithdrawalsMissingQuoteCount: 1,
      pendingReviewCount: 1,
      pendingProposalCount: 1,
    });
    expect(month.cashAccounts).toEqual([
      {
        accountId: bankAccountId,
        name: "Banco reservado",
        kind: "bank",
        includedInCash: false,
        balanceMinor: "55000",
      },
      {
        accountId: cashAccountId,
        name: "Efectivo local",
        kind: "cash",
        includedInCash: true,
        balanceMinor: "150000",
      },
    ]);

    const day = await readOperationalDashboard(runtime, {
      workspaceId: workspaceA,
      from: "2026-12-09",
      to: "2026-12-09",
      sellerPartyId: null,
    });
    expect(day).toMatchObject({
      sales: { netAmountMinor: "0", vatAmountMinor: "0", totalAmountMinor: "0" },
      collectedAmountMinor: "0",
      receivableOpenAmountMinor: "373500",
      commissions: { accruedAmountMinor: "0", paidAmountMinor: "0", pendingAmountMinor: "0" },
      checksInPortfolioAmountMinor: "0",
      withholdingsAmountMinor: "0",
      economicExpenseAmountMinor: "0",
      paidAmountMinor: "0",
      payableOpenAmountMinor: "15100",
      cashIncludedAmountMinor: "140000",
      estimatedVat: { debitAmountMinor: "0", creditAmountMinor: "0", netAmountMinor: "0" },
      partnerWithdrawalsAmountMinor: "0",
      partnerWithdrawalsUsdAmountMinor: "0",
      partnerWithdrawalsMissingQuoteCount: 0,
      pendingReviewCount: 1,
      pendingProposalCount: 1,
    });
    expect(
      day.cashAccounts?.find((account) => account.accountId === cashAccountId)?.balanceMinor,
    ).toBe("140000");
  }, 30_000);

  it("keeps a seller on their sales and allocated collections", async () => {
    const own = await readOperationalDashboard(runtime, {
      workspaceId: workspaceA,
      from: "2026-12-01",
      to: "2026-12-31",
      sellerPartyId,
    });
    expect(own).toEqual({
      currency: "ARS",
      from: "2026-12-01",
      to: "2026-12-31",
      scope: "seller",
      sales: {
        netAmountMinor: "100000",
        vatAmountMinor: "21000",
        totalAmountMinor: "121000",
        invoiced: false,
      },
      collectedAmountMinor: "60000",
      receivableOpenAmountMinor: "121500",
      commissions: { accruedAmountMinor: "0", paidAmountMinor: "0", pendingAmountMinor: "0" },
      checksInPortfolioAmountMinor: "0",
      withholdingsAmountMinor: "0",
    });
    const other = await readOperationalDashboard(runtime, {
      workspaceId: workspaceA,
      from: "2026-12-01",
      to: "2026-12-31",
      sellerPartyId: otherSellerPartyId,
    });
    expect(other.sales.totalAmountMinor).toBe("242000");
    expect(other.collectedAmountMinor).toBe("0");
    expect(other.receivableOpenAmountMinor).toBe("242000");
  });

  it("does not leak another workspace", async () => {
    const empty = await readOperationalDashboard(runtime, {
      workspaceId: workspaceB,
      from: "2026-12-01",
      to: "2026-12-31",
      sellerPartyId: null,
    });
    expect(empty).toMatchObject({
      sales: { netAmountMinor: "0", vatAmountMinor: "0", totalAmountMinor: "0" },
      collectedAmountMinor: "0",
      receivableOpenAmountMinor: "0",
      commissions: { accruedAmountMinor: "0", paidAmountMinor: "0", pendingAmountMinor: "0" },
      checksInPortfolioAmountMinor: "0",
      withholdingsAmountMinor: "0",
      economicExpenseAmountMinor: "0",
      paidAmountMinor: "0",
      payableOpenAmountMinor: "0",
      cashAccounts: [],
      cashIncludedAmountMinor: "0",
      partnerWithdrawalsAmountMinor: "0",
      partnerWithdrawalsUsdAmountMinor: "0",
      partnerWithdrawalsMissingQuoteCount: 0,
      pendingReviewCount: 0,
      pendingProposalCount: 0,
    });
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

function sale(
  workspaceId: string,
  actorId: string,
  customerPartyId: string,
  sellerPartyId: string,
  saleId: string,
  saleDate: string,
  netAmountMinor: string,
) {
  return identity(workspaceId, actorId, saleId, {
    saleId,
    customerPartyId,
    sellerPartyId,
    description: "Repuesto",
    saleDate,
    dueDate: "2026-12-31",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor,
  });
}

function collection(
  workspaceId: string,
  actorId: string,
  customerPartyId: string,
  financialAccountId: string,
  amountMinor: string,
  collectionDate: string,
  allocations: CollectionRecording["allocations"],
): CollectionRecording {
  return {
    ...identity(workspaceId, actorId, randomUUID(), {}),
    collectionId: randomUUID(),
    customerPartyId,
    financialAccountId,
    amountMinor,
    collectionDate,
    currency: "ARS",
    allocations,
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
