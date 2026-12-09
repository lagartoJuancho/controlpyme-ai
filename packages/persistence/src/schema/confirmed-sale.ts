import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  numeric,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { customer, seller } from "./master-data.js";
import { amountMinorColumn, currencyColumn, exactRateColumn } from "./money-columns.js";
import { tenantWorkspacePolicy } from "./rls.js";
import { tenantOwnedForeignKey, tenantOwnedPrimaryKey } from "./tenant-owned.js";

/**
 * Confirmed sale and its derived receivable (EP-14-009, VS-01).
 *
 * A confirmed sale stores net, VAT and total. The receivable is the total the
 * customer owes. Invoicing stays "not_invoiced" and collection stays "pending"
 * because this slice does not issue an invoice or record a collection.
 * commission_rate_snapshot is null: no seller commission rule is configured,
 * and this command does not generate a commission. It also writes no cash movement.
 */

export const salesSchema = pgSchema("sales");

export const sale = salesSchema
  .table(
    "sale",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      customerPartyId: uuid("customer_party_id").notNull(),
      sellerPartyId: uuid("seller_party_id").notNull(),
      description: text("description").notNull(),
      saleDate: date("sale_date", { mode: "string" }).notNull(),
      dueDate: date("due_date", { mode: "string" }).notNull(),
      expectedCashDate: date("expected_cash_date", { mode: "string" }).notNull(),
      currency: currencyColumn(),
      netAmountMinor: amountMinorColumn("net_amount_minor"),
      vatAmountMinor: amountMinorColumn("vat_amount_minor"),
      totalAmountMinor: amountMinorColumn("total_amount_minor"),
      salesVatRate: exactRateColumn("sales_vat_rate"),
      commissionRateSnapshot: numeric("commission_rate_snapshot", { mode: "string" }),
      invoicingState: text("invoicing_state").notNull(),
      collectionState: text("collection_state").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "sale_customer_fk",
        workspaceId: table.workspaceId,
        parentId: table.customerPartyId,
        foreignWorkspaceId: customer.workspaceId,
        foreignId: customer.partyId,
      }),
      tenantOwnedForeignKey({
        name: "sale_seller_fk",
        workspaceId: table.workspaceId,
        parentId: table.sellerPartyId,
        foreignWorkspaceId: seller.workspaceId,
        foreignId: seller.partyId,
      }),
      check("sale_net_positive", sql`${table.netAmountMinor} > 0`),
      check("sale_vat_non_negative", sql`${table.vatAmountMinor} >= 0`),
      check(
        "sale_total_is_net_plus_vat",
        sql`${table.totalAmountMinor} = ${table.netAmountMinor} + ${table.vatAmountMinor}`,
      ),
      check("sale_sales_vat_rate", sql`${table.salesVatRate} = 0.21`),
      check("sale_not_invoiced", sql`${table.invoicingState} = 'not_invoiced'`),
      check("sale_collection_pending", sql`${table.collectionState} = 'pending'`),
      tenantWorkspacePolicy("sale_workspace"),
    ],
  )
  .enableRLS();

export const receivable = salesSchema
  .table(
    "receivable",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      saleId: uuid("sale_id").notNull(),
      currency: currencyColumn(),
      originalAmountMinor: amountMinorColumn("original_amount_minor"),
      collectedAmountMinor: bigint("collected_amount_minor", { mode: "bigint" }).notNull(),
      openAmountMinor: amountMinorColumn("open_amount_minor"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "receivable_sale_fk",
        workspaceId: table.workspaceId,
        parentId: table.saleId,
        foreignWorkspaceId: sale.workspaceId,
        foreignId: sale.id,
      }),
      uniqueIndex("receivable_sale_workspace_uq").on(table.workspaceId, table.saleId),
      check("receivable_original_positive", sql`${table.originalAmountMinor} > 0`),
      check(
        "receivable_uncollected",
        sql`${table.collectedAmountMinor} = 0 AND ${table.openAmountMinor} = ${table.originalAmountMinor}`,
      ),
      tenantWorkspacePolicy("receivable_workspace"),
    ],
  )
  .enableRLS();
