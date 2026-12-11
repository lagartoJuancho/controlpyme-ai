/**
 * Document intake against PostgreSQL 18.
 * Commands run as controlpyme_runtime. Bytes go to a local directory.
 */
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recordCollection } from "./collection.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { confirmSale } from "./confirmed-sale.js";
import {
  discardDocumentReview,
  DocumentIntakeError,
  linkDocumentReview,
  listPendingDocumentReviews,
  receiveDocument,
} from "./document-intake.js";
import { confirmExpense } from "./expense.js";
import { openFinancialAccount, registerCompany, registerParty } from "./master-data.js";
import { recordPayment } from "./payment.js";
import { LocalDiskBlobStore } from "./storage.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";
const pdf = new Uint8Array(Buffer.from("%PDF-1.4\nfactura\n%%EOF\n"));
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

describe.runIf(runIntegration)("document intake (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  let storageRoot: string;
  let storage: LocalDiskBlobStore;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminUser = randomUUID();
  const operatorUser = randomUUID();
  const sellerUser = randomUUID();
  const ownerUser = randomUUID();
  const customerPartyId = randomUUID();
  const sellerPartyId = randomUUID();
  const supplierPartyId = randomUUID();
  const cashAccountId = randomUUID();

  beforeAll(async () => {
    storageRoot = await mkdtemp(join(tmpdir(), "cpy-docs-"));
    storage = new LocalDiskBlobStore(storageRoot);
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
        adminUser,
        `wos-${adminUser}`,
        `${adminUser}@example.com`,
        operatorUser,
        `wos-${operatorUser}`,
        `${operatorUser}@example.com`,
        sellerUser,
        `wos-${sellerUser}`,
        `${sellerUser}@example.com`,
        ownerUser,
        `wos-${ownerUser}`,
        `${ownerUser}@example.com`,
      ],
    );
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status)
       VALUES ($1, $2, 'ADMIN', 'ACTIVE'), ($1, $3, 'OPERATOR', 'ACTIVE'),
              ($1, $4, 'SELLER', 'ACTIVE'), ($1, $5, 'OWNER', 'ACTIVE')`,
      [workspaceA, adminUser, operatorUser, sellerUser, ownerUser],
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
        displayName: "Vendedor Norte",
        customer: false,
        seller: true,
        sellerUserId: sellerUser,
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
  });

  afterAll(async () => {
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
      "treasury.payment",
      "treasury.collection",
      "treasury.cash_movement",
      "expenses.payable",
      "expenses.expense",
      "sales.receivable",
      "sales.sale",
      "parties.supplier",
      "parties.seller",
      "parties.customer",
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
      [adminUser, operatorUser, sellerUser, ownerUser],
    ]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
    await rm(storageRoot, { recursive: true, force: true });
  });

  it("keeps an unlinked receipt in review and links or discards it without creating money", async () => {
    const sale = await confirmSale(
      runtime,
      identity(workspaceA, adminUser, "sale", {
        saleId: randomUUID(),
        customerPartyId,
        sellerPartyId,
        description: "Repuesto",
        saleDate: "2026-12-01",
        dueDate: "2026-12-31",
        expectedCashDate: "2026-12-20",
        currency: "ARS",
        netAmountMinor: "100000",
      }),
    );
    const expense = await confirmExpense(
      runtime,
      identity(workspaceA, adminUser, "expense", {
        expenseId: randomUUID(),
        supplierPartyId,
        description: "Insumo",
        expenseDate: "2026-12-02",
        dueDate: "2026-12-20",
        expectedPaymentDate: "2026-12-18",
        currency: "ARS",
        invoiceKind: "C",
        totalAmountMinor: "50000",
      }),
    );
    const collection = await recordCollection(
      runtime,
      identity(workspaceA, adminUser, "collection", {
        collectionId: randomUUID(),
        customerPartyId,
        financialAccountId: cashAccountId,
        amountMinor: sale.result.totalAmountMinor,
        collectionDate: "2026-12-03",
        currency: "ARS",
        allocations: [{ saleId: sale.result.saleId, amountMinor: sale.result.totalAmountMinor }],
      }),
    );
    const payment = await recordPayment(
      runtime,
      identity(workspaceA, adminUser, "payment", {
        paymentId: randomUUID(),
        supplierPartyId,
        financialAccountId: cashAccountId,
        amountMinor: "50000",
        paymentDate: "2026-12-04",
        currency: "ARS",
        allocations: [{ expenseId: expense.result.expenseId, amountMinor: "50000" }],
      }),
    );

    const attached = await receiveDocument(
      runtime,
      receipt(storage, workspaceA, sellerUser, "attached", {
        classification: "invoice",
        subject: { type: "sale", id: sale.result.saleId },
      }),
    );
    expect(attached.result).toMatchObject({
      linkStatus: "linked",
      reviewItemId: null,
      financialMovementCreated: false,
      subject: { type: "sale", id: sale.result.saleId },
    });
    await expect(
      receiveDocument(
        runtime,
        receipt(storage, workspaceA, sellerUser, "seller-expense", {
          bytes: jpeg,
          declaredMediaType: "image/jpeg",
          classification: "ticket",
          subject: { type: "expense", id: expense.result.expenseId },
        }),
      ),
    ).rejects.toBeInstanceOf(DocumentIntakeError);

    const loosePdf = new Uint8Array(Buffer.from("%PDF-1.4\nsuelto\n%%EOF\n"));
    const loose = await receiveDocument(
      runtime,
      receipt(storage, workspaceA, ownerUser, "loose", {
        bytes: loosePdf,
        classification: "transfer_receipt",
      }),
    );
    expect(loose.result.linkStatus).toBe("unlinked");
    expect(loose.result.reviewItemId).not.toBeNull();
    const again = await receiveDocument(
      runtime,
      receipt(storage, workspaceA, adminUser, "duplicate", {
        bytes: loosePdf,
        classification: "transfer_receipt",
      }),
    );
    expect(again.result.duplicateOfDocumentId).toBe(loose.result.documentId);
    expect(again.result.storedBlobId).toBe(loose.result.storedBlobId);
    expect(await count(pool, "documents.stored_blob", workspaceA)).toBe(2);

    const pending = await listPendingDocumentReviews(runtime, workspaceA);
    expect(pending.map((item) => item.source)).toEqual(["human_upload", "human_upload"]);
    const reviewId = loose.result.reviewItemId;
    if (reviewId === null || again.result.reviewItemId === null) {
      throw new Error("missing review");
    }
    await pool.query(
      `UPDATE documents.review_item SET source = 'ai_proposal' WHERE workspace_id = $1 AND id = $2`,
      [workspaceA, again.result.reviewItemId],
    );
    const withProposal = await listPendingDocumentReviews(runtime, workspaceA);
    expect(
      withProposal.find((item) => item.reviewItemId === again.result.reviewItemId)?.source,
    ).toBe("ai_proposal");

    await expect(
      linkDocumentReview(
        runtime,
        identity(workspaceA, sellerUser, "seller-link", {
          reviewItemId: reviewId,
          linkId: randomUUID(),
          subject: { type: "expense", id: expense.result.expenseId },
        }),
      ),
    ).rejects.toBeInstanceOf(DocumentIntakeError);
    const linked = await linkDocumentReview(
      runtime,
      identity(workspaceA, operatorUser, "link", {
        reviewItemId: reviewId,
        linkId: randomUUID(),
        subject: { type: "expense", id: expense.result.expenseId },
      }),
    );
    expect(linked.result).toMatchObject({
      status: "linked",
      financialMovementCreated: false,
      subject: { type: "expense", id: expense.result.expenseId },
    });
    const discarded = await discardDocumentReview(
      runtime,
      identity(workspaceA, adminUser, "discard", {
        reviewItemId: again.result.reviewItemId,
      }),
    );
    expect(discarded.result).toMatchObject({ status: "discarded", bytesRetained: true });
    expect(await count(pool, "documents.stored_blob", workspaceA)).toBe(2);
    expect(await count(pool, "documents.document", workspaceA)).toBe(3);

    const toCollection = await receiveDocument(
      runtime,
      receipt(storage, workspaceA, operatorUser, "collection-doc", {
        bytes: new Uint8Array(Buffer.from("%PDF-1.4\ncobro\n%%EOF\n")),
        classification: "transfer_receipt",
        subject: { type: "collection", id: collection.result.collectionId },
      }),
    );
    const toPayment = await receiveDocument(
      runtime,
      receipt(storage, workspaceA, operatorUser, "payment-doc", {
        bytes: new Uint8Array(Buffer.from("%PDF-1.4\npago\n%%EOF\n")),
        classification: "ticket",
        subject: { type: "payment", id: payment.result.paymentId },
      }),
    );
    expect(toCollection.result.linkStatus).toBe("linked");
    expect(toPayment.result.linkStatus).toBe("linked");
    expect(await count(pool, "sales.sale", workspaceA)).toBe(1);
    expect(await count(pool, "expenses.expense", workspaceA)).toBe(1);
  });

  it("hides another workspace from the runtime role", async () => {
    const client = await pool.connect();
    try {
      const visible = await asRuntime(client, workspaceA, async (query) => {
        const documents = await query.query(`SELECT 1 FROM documents.document`);
        const reviews = await query.query(`SELECT 1 FROM documents.review_item`);
        return (documents.rowCount ?? 0) + (reviews.rowCount ?? 0);
      });
      expect(visible).toBeGreaterThan(0);
      const hidden = await asRuntime(client, null, async (query) => {
        const documents = await query.query(`SELECT 1 FROM documents.document`);
        const blobs = await query.query(`SELECT 1 FROM documents.stored_blob`);
        return (documents.rowCount ?? 0) + (blobs.rowCount ?? 0);
      });
      expect(hidden).toBe(0);
      await expect(
        asRuntime(client, workspaceB, (query) =>
          query.query(
            `INSERT INTO documents.stored_blob (
               workspace_id, id, sha256, byte_size, detected_media_type, storage_key
             ) VALUES ($1, $2, $3, 4, 'application/pdf', $4)`,
            [workspaceA, randomUUID(), "b".repeat(64), `${workspaceA}/${"b".repeat(64)}`],
          ),
        ),
      ).rejects.toThrow(/row-level security/i);
    } finally {
      client.release();
    }
  });
});

function receipt(
  storage: LocalDiskBlobStore,
  workspaceId: string,
  actorId: string,
  idempotencyKey: string,
  fields: {
    classification: "invoice" | "transfer_receipt" | "ticket";
    bytes?: Uint8Array;
    declaredMediaType?: string;
    subject?: { type: "sale" | "expense" | "collection" | "payment"; id: string };
  },
) {
  return {
    ...identity(workspaceId, actorId, idempotencyKey, {}),
    documentId: randomUUID(),
    blobId: randomUUID(),
    originalFilename: "comprobante.pdf",
    declaredMediaType: fields.declaredMediaType ?? "application/pdf",
    classification: fields.classification,
    bytes: fields.bytes ?? pdf,
    storage,
    ...(fields.subject === undefined ? {} : { subject: fields.subject }),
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
    await client.query("ROLLBACK");
    throw error;
  }
}
