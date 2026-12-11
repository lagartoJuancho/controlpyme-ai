import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  integer,
  numeric,
  pgSchema,
  primaryKey,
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
 * customer owes. The billing axis (billing_status) is independent of the
 * collection axis: pending_invoice, invoiced or no_invoice. A no_invoice sale
 * carries VAT zero, so its total is its net. The invoice reference is data the
 * accountant attaches; it never changes collection.
 * commission_rate_snapshot freezes the seller percent at confirmation. A rate
 * above zero accrues a commission on the net. The sale itself writes no cash.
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
      billingStatus: text("billing_status").notNull().default("pending_invoice"),
      invoiceType: text("invoice_type"),
      invoicePointOfSale: integer("invoice_point_of_sale"),
      invoiceNumber: integer("invoice_number"),
      invoiceCae: text("invoice_cae"),
      collectionState: text("collection_state").notNull(),
      status: text("status").notNull().default("confirmed"),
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
      check(
        "sale_commission_rate_snapshot",
        sql`${table.commissionRateSnapshot} IS NULL OR (
          ${table.commissionRateSnapshot} >= 0 AND ${table.commissionRateSnapshot} <= 100
        )`,
      ),
      check(
        "sale_billing_status",
        sql`${table.billingStatus} IN ('pending_invoice', 'invoiced', 'no_invoice')`,
      ),
      check(
        "sale_no_invoice_has_no_vat",
        sql`${table.billingStatus} <> 'no_invoice' OR ${table.vatAmountMinor} = 0`,
      ),
      check(
        "sale_invoice_type",
        sql`${table.invoiceType} IS NULL OR ${table.invoiceType} IN ('A', 'B', 'C')`,
      ),
      check(
        "sale_invoice_point_of_sale",
        sql`${table.invoicePointOfSale} IS NULL OR ${table.invoicePointOfSale} BETWEEN 1 AND 99999`,
      ),
      check(
        "sale_invoice_number",
        sql`${table.invoiceNumber} IS NULL OR ${table.invoiceNumber} BETWEEN 1 AND 99999999`,
      ),
      check(
        "sale_invoice_cae",
        sql`${table.invoiceCae} IS NULL OR ${table.invoiceCae} ~ '^[0-9]{14}$'`,
      ),
      check(
        "sale_invoice_data_only_when_invoiced",
        sql`${table.billingStatus} = 'invoiced' OR (
          ${table.invoiceType} IS NULL
          AND ${table.invoicePointOfSale} IS NULL
          AND ${table.invoiceNumber} IS NULL
          AND ${table.invoiceCae} IS NULL
        )`,
      ),
      check("sale_collection_pending", sql`${table.collectionState} = 'pending'`),
      check("sale_status", sql`${table.status} IN ('confirmed', 'voided')`),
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
        sql`${table.collectedAmountMinor} = 0 AND (
          ${table.openAmountMinor} = ${table.originalAmountMinor}
          OR ${table.openAmountMinor} = 0
        )`,
      ),
      tenantWorkspacePolicy("receivable_workspace"),
    ],
  )
  .enableRLS();

/**
 * Sale proposal (D-STATE-002, D-DOM-004, ST-AI-001…004).
 * A proposal is not a sale. It stores the net the seller or admin entered.
 * VAT, the receivable and cash appear only when an admin confirms the current
 * version, which creates a separate confirmed sale.
 */
export const saleProposal = salesSchema
  .table(
    "sale_proposal",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      status: text("status").notNull(),
      currentVersion: integer("current_version").notNull(),
      confirmedSaleId: uuid("confirmed_sale_id"),
      createdByUserId: uuid("created_by_user_id").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "sale_proposal_confirmed_sale_fk",
        workspaceId: table.workspaceId,
        parentId: table.confirmedSaleId,
        foreignWorkspaceId: sale.workspaceId,
        foreignId: sale.id,
      }),
      check("sale_proposal_version_positive", sql`${table.currentVersion} >= 1`),
      check(
        "sale_proposal_status",
        sql`${table.status} IN ('pending_review', 'accepted', 'corrected_and_accepted', 'rejected')`,
      ),
      check(
        "sale_proposal_confirm_link",
        sql`(
          ${table.status} IN ('accepted', 'corrected_and_accepted')
          AND ${table.confirmedSaleId} IS NOT NULL
        ) OR (
          ${table.status} IN ('pending_review', 'rejected')
          AND ${table.confirmedSaleId} IS NULL
        )`,
      ),
      tenantWorkspacePolicy("sale_proposal_workspace"),
    ],
  )
  .enableRLS();

export const saleProposalVersion = salesSchema
  .table(
    "sale_proposal_version",
    {
      workspaceId: uuid("workspace_id").notNull(),
      proposalId: uuid("proposal_id").notNull(),
      version: integer("version").notNull(),
      customerPartyId: uuid("customer_party_id").notNull(),
      sellerPartyId: uuid("seller_party_id").notNull(),
      description: text("description").notNull(),
      saleDate: date("sale_date", { mode: "string" }).notNull(),
      dueDate: date("due_date", { mode: "string" }).notNull(),
      expectedCashDate: date("expected_cash_date", { mode: "string" }).notNull(),
      currency: currencyColumn(),
      netAmountMinor: amountMinorColumn("net_amount_minor"),
      actorUserId: uuid("actor_user_id").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      primaryKey({ columns: [table.workspaceId, table.proposalId, table.version] }),
      tenantOwnedForeignKey({
        name: "sale_proposal_version_proposal_fk",
        workspaceId: table.workspaceId,
        parentId: table.proposalId,
        foreignWorkspaceId: saleProposal.workspaceId,
        foreignId: saleProposal.id,
      }),
      tenantOwnedForeignKey({
        name: "sale_proposal_version_customer_fk",
        workspaceId: table.workspaceId,
        parentId: table.customerPartyId,
        foreignWorkspaceId: customer.workspaceId,
        foreignId: customer.partyId,
      }),
      tenantOwnedForeignKey({
        name: "sale_proposal_version_seller_fk",
        workspaceId: table.workspaceId,
        parentId: table.sellerPartyId,
        foreignWorkspaceId: seller.workspaceId,
        foreignId: seller.partyId,
      }),
      check("sale_proposal_version_positive", sql`${table.version} >= 1`),
      check("sale_proposal_net_positive", sql`${table.netAmountMinor} > 0`),
      tenantWorkspacePolicy("sale_proposal_version_workspace"),
    ],
  )
  .enableRLS();
