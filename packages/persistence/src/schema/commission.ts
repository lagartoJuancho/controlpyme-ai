import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sale } from "./confirmed-sale.js";
import { financialAccount, seller, treasurySchema } from "./master-data.js";
import { currencyColumn } from "./money-columns.js";
import { tenantWorkspacePolicy } from "./rls.js";
import { tenantOwnedForeignKey, tenantOwnedPrimaryKey } from "./tenant-owned.js";

/**
 * Seller commission accrued when a sale is confirmed (Juan, this cut).
 * The amount is half-up of the sale net times the frozen percent. A payment
 * reduces that obligation and leaves cash. It is not an expense and has no VAT credit.
 */
export const commissionsSchema = pgSchema("commissions");

export const saleCommission = commissionsSchema
  .table(
    "sale_commission",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      saleId: uuid("sale_id").notNull(),
      sellerPartyId: uuid("seller_party_id").notNull(),
      currency: currencyColumn(),
      accruedAmountMinor: bigint("accrued_amount_minor", { mode: "bigint" }).notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "sale_commission_sale_fk",
        workspaceId: table.workspaceId,
        parentId: table.saleId,
        foreignWorkspaceId: sale.workspaceId,
        foreignId: sale.id,
      }),
      tenantOwnedForeignKey({
        name: "sale_commission_seller_fk",
        workspaceId: table.workspaceId,
        parentId: table.sellerPartyId,
        foreignWorkspaceId: seller.workspaceId,
        foreignId: seller.partyId,
      }),
      uniqueIndex("sale_commission_sale_uq").on(table.workspaceId, table.saleId),
      check("sale_commission_accrued_positive", sql`${table.accruedAmountMinor} > 0`),
      tenantWorkspacePolicy("sale_commission_workspace"),
    ],
  )
  .enableRLS();

export const commissionPayment = commissionsSchema
  .table(
    "commission_payment",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      saleCommissionId: uuid("sale_commission_id").notNull(),
      financialAccountId: uuid("financial_account_id").notNull(),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      paymentDate: date("payment_date", { mode: "string" }).notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "commission_payment_commission_fk",
        workspaceId: table.workspaceId,
        parentId: table.saleCommissionId,
        foreignWorkspaceId: saleCommission.workspaceId,
        foreignId: saleCommission.id,
      }),
      tenantOwnedForeignKey({
        name: "commission_payment_account_fk",
        workspaceId: table.workspaceId,
        parentId: table.financialAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      check("commission_payment_amount_positive", sql`${table.amountMinor} > 0`),
      tenantWorkspacePolicy("commission_payment_workspace"),
    ],
  )
  .enableRLS();

export const commissionCashMovement = treasurySchema
  .table(
    "commission_cash_movement",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      financialAccountId: uuid("financial_account_id").notNull(),
      commissionPaymentId: uuid("commission_payment_id").notNull(),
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
        name: "commission_cash_account_fk",
        workspaceId: table.workspaceId,
        parentId: table.financialAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      tenantOwnedForeignKey({
        name: "commission_cash_payment_fk",
        workspaceId: table.workspaceId,
        parentId: table.commissionPaymentId,
        foreignWorkspaceId: commissionPayment.workspaceId,
        foreignId: commissionPayment.id,
      }),
      uniqueIndex("commission_cash_payment_uq").on(table.workspaceId, table.commissionPaymentId),
      check("commission_cash_direction_out", sql`${table.direction} = 'out'`),
      check("commission_cash_amount_positive", sql`${table.amountMinor} > 0`),
      tenantWorkspacePolicy("commission_cash_workspace"),
    ],
  )
  .enableRLS();
