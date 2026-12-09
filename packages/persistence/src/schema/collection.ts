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
 * A bank or cash collection writes one incoming movement for the received amount.
 * A withholding reduces the receivable and does not enter cash. A received check
 * reduces the receivable while it is in portfolio and enters a bank account only
 * when it clears. A canje account does not move cash. Opening balances are not
 * stored. A balance is the sum of confirmed movements.
 */

export const collection = treasurySchema
  .table(
    "collection",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      customerPartyId: uuid("customer_party_id").notNull(),
      financialAccountId: uuid("financial_account_id"),
      instrument: text("instrument").notNull().default("account"),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      withholdingAmountMinor: bigint("withholding_amount_minor", { mode: "bigint" })
        .notNull()
        .default(sql`0`),
      withholdingKind: text("withholding_kind"),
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
      check("collection_instrument", sql`${table.instrument} IN ('account', 'check')`),
      check(
        "collection_account_by_instrument",
        sql`(
          (${table.instrument} = 'account' AND ${table.financialAccountId} IS NOT NULL)
          OR
          (${table.instrument} = 'check' AND ${table.financialAccountId} IS NULL)
        )`,
      ),
      check("collection_withholding_non_negative", sql`${table.withholdingAmountMinor} >= 0`),
      check(
        "collection_withholding_kind",
        sql`(
          (${table.withholdingAmountMinor} = 0 AND ${table.withholdingKind} IS NULL)
          OR
          (
            ${table.withholdingAmountMinor} > 0
            AND ${table.withholdingKind} IN ('iibb', 'ganancias', 'suss', 'iva', 'otra')
          )
        )`,
      ),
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

export const collectionAllocationReversal = reconciliationSchema
  .table(
    "collection_allocation_reversal",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      allocationId: uuid("allocation_id").notNull(),
      collectionId: uuid("collection_id").notNull(),
      saleId: uuid("sale_id").notNull(),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      reversalDate: date("reversal_date", { mode: "string" }).notNull(),
      reason: text("reason").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "reversal_allocation_fk",
        workspaceId: table.workspaceId,
        parentId: table.allocationId,
        foreignWorkspaceId: collectionSaleAllocation.workspaceId,
        foreignId: collectionSaleAllocation.id,
      }),
      tenantOwnedForeignKey({
        name: "reversal_collection_fk",
        workspaceId: table.workspaceId,
        parentId: table.collectionId,
        foreignWorkspaceId: collection.workspaceId,
        foreignId: collection.id,
      }),
      tenantOwnedForeignKey({
        name: "reversal_sale_fk",
        workspaceId: table.workspaceId,
        parentId: table.saleId,
        foreignWorkspaceId: sale.workspaceId,
        foreignId: sale.id,
      }),
      uniqueIndex("reversal_allocation_uq").on(table.workspaceId, table.allocationId),
      check("reversal_amount_positive", sql`${table.amountMinor} > 0`),
      check("reversal_reason", sql`${table.reason} = 'check_bounced'`),
      tenantWorkspacePolicy("reversal_workspace"),
    ],
  )
  .enableRLS();

export const receivedCheck = treasurySchema
  .table(
    "received_check",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      collectionId: uuid("collection_id").notNull(),
      checkNumber: text("check_number").notNull(),
      issuerBank: text("issuer_bank").notNull(),
      issueDate: date("issue_date", { mode: "string" }),
      dueDate: date("due_date", { mode: "string" }).notNull(),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      status: text("status").notNull(),
      depositDate: date("deposit_date", { mode: "string" }),
      clearDate: date("clear_date", { mode: "string" }),
      clearedFinancialAccountId: uuid("cleared_financial_account_id"),
      bounceDate: date("bounce_date", { mode: "string" }),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "received_check_collection_fk",
        workspaceId: table.workspaceId,
        parentId: table.collectionId,
        foreignWorkspaceId: collection.workspaceId,
        foreignId: collection.id,
      }),
      tenantOwnedForeignKey({
        name: "received_check_account_fk",
        workspaceId: table.workspaceId,
        parentId: table.clearedFinancialAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      uniqueIndex("received_check_collection_uq").on(table.workspaceId, table.collectionId),
      check("received_check_amount_positive", sql`${table.amountMinor} > 0`),
      check(
        "received_check_status",
        sql`${table.status} IN ('in_portfolio', 'deposited', 'cleared', 'bounced')`,
      ),
      check(
        "received_check_status_shape",
        sql`(
          (
            ${table.status} = 'in_portfolio'
            AND ${table.depositDate} IS NULL
            AND ${table.clearDate} IS NULL
            AND ${table.clearedFinancialAccountId} IS NULL
            AND ${table.bounceDate} IS NULL
          )
          OR
          (
            ${table.status} = 'deposited'
            AND ${table.depositDate} IS NOT NULL
            AND ${table.clearDate} IS NULL
            AND ${table.clearedFinancialAccountId} IS NULL
            AND ${table.bounceDate} IS NULL
          )
          OR
          (
            ${table.status} = 'cleared'
            AND ${table.depositDate} IS NOT NULL
            AND ${table.clearDate} IS NOT NULL
            AND ${table.clearedFinancialAccountId} IS NOT NULL
            AND ${table.bounceDate} IS NULL
          )
          OR
          (
            ${table.status} = 'bounced'
            AND ${table.clearDate} IS NULL
            AND ${table.clearedFinancialAccountId} IS NULL
            AND ${table.bounceDate} IS NOT NULL
          )
        )`,
      ),
      tenantWorkspacePolicy("received_check_workspace"),
    ],
  )
  .enableRLS();
