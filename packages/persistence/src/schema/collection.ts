import { sql } from "drizzle-orm";
import { bigint, check, date, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sale } from "./confirmed-sale.js";
import { customer, financialAccount, treasurySchema } from "./master-data.js";
import { currencyColumn } from "./money-columns.js";
import { payment } from "./payment.js";
import { reconciliationSchema } from "./reconciliation.js";
import { tenantWorkspacePolicy } from "./rls.js";
import { tenantOwnedForeignKey, tenantOwnedPrimaryKey } from "./tenant-owned.js";

export { reconciliationSchema };

/**
 * Collection, its cash movement, and the sale allocation (EP-14-010, VS-02).
 * A bank or cash collection writes one incoming movement for the full amount.
 * Only an allocation reduces the receivable. A canje account does not move cash:
 * the collection is fully allocated and no cash movement is written.
 * Opening balances are not stored. A balance is the sum of confirmed movements.
 */

export const collection = treasurySchema
  .table(
    "collection",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      customerPartyId: uuid("customer_party_id").notNull(),
      financialAccountId: uuid("financial_account_id").notNull(),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      collectionDate: date("collection_date", { mode: "string" }).notNull(),
      note: text("note"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "collection_customer_fk",
        workspaceId: table.workspaceId,
        parentId: table.customerPartyId,
        foreignWorkspaceId: customer.workspaceId,
        foreignId: customer.partyId,
      }),
      tenantOwnedForeignKey({
        name: "collection_account_fk",
        workspaceId: table.workspaceId,
        parentId: table.financialAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      check("collection_amount_positive", sql`${table.amountMinor} > 0`),
      tenantWorkspacePolicy("collection_workspace"),
    ],
  )
  .enableRLS();

export const cashMovement = treasurySchema
  .table(
    "cash_movement",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      financialAccountId: uuid("financial_account_id").notNull(),
      collectionId: uuid("collection_id"),
      paymentId: uuid("payment_id"),
      direction: text("direction").notNull(),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      movementDate: date("movement_date", { mode: "string" }).notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "cash_movement_account_fk",
        workspaceId: table.workspaceId,
        parentId: table.financialAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      tenantOwnedForeignKey({
        name: "cash_movement_collection_fk",
        workspaceId: table.workspaceId,
        parentId: table.collectionId,
        foreignWorkspaceId: collection.workspaceId,
        foreignId: collection.id,
      }),
      tenantOwnedForeignKey({
        name: "cash_movement_payment_fk",
        workspaceId: table.workspaceId,
        parentId: table.paymentId,
        foreignWorkspaceId: payment.workspaceId,
        foreignId: payment.id,
      }),
      uniqueIndex("cash_movement_collection_uq").on(table.workspaceId, table.collectionId),
      uniqueIndex("cash_movement_payment_uq").on(table.workspaceId, table.paymentId),
      check("cash_movement_direction", sql`${table.direction} IN ('in', 'out')`),
      check(
        "cash_movement_one_source",
        sql`(
          (${table.collectionId} IS NOT NULL AND ${table.paymentId} IS NULL AND ${table.direction} = 'in')
          OR
          (${table.paymentId} IS NOT NULL AND ${table.collectionId} IS NULL AND ${table.direction} = 'out')
        )`,
      ),
      check("cash_movement_amount_positive", sql`${table.amountMinor} > 0`),
      tenantWorkspacePolicy("cash_movement_workspace"),
    ],
  )
  .enableRLS();

export const collectionSaleAllocation = reconciliationSchema
  .table(
    "collection_sale_allocation",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      collectionId: uuid("collection_id").notNull(),
      saleId: uuid("sale_id").notNull(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "allocation_collection_fk",
        workspaceId: table.workspaceId,
        parentId: table.collectionId,
        foreignWorkspaceId: collection.workspaceId,
        foreignId: collection.id,
      }),
      tenantOwnedForeignKey({
        name: "allocation_sale_fk",
        workspaceId: table.workspaceId,
        parentId: table.saleId,
        foreignWorkspaceId: sale.workspaceId,
        foreignId: sale.id,
      }),
      uniqueIndex("allocation_collection_sale_uq").on(
        table.workspaceId,
        table.collectionId,
        table.saleId,
      ),
      check("allocation_amount_positive", sql`${table.amountMinor} > 0`),
      tenantWorkspacePolicy("allocation_workspace"),
    ],
  )
  .enableRLS();
