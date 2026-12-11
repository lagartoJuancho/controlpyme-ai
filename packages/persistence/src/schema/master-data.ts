import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  numeric,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { workspace } from "./access-identity.js";
import { currencyColumn, exactRateColumn } from "./money-columns.js";
import { tenantOwnedForeignKey, tenantOwnedPrimaryKey } from "./tenant-owned.js";
import { tenantWorkspacePolicy } from "./rls.js";

/**
 * Minimal EP-14-008 master data.
 * Party roles are Customer, Seller, Supplier and Partner. A party may hold more than one.
 * Financial accounts are bank, cash, or canje. Canje cancels a receivable later
 * without moving cash and is excluded from the cash total.
 * The company row records the documented fiscal profile; it does not issue invoices.
 */

export const organizationSchema = pgSchema("organization");
export const partiesSchema = pgSchema("parties");
export const treasurySchema = pgSchema("treasury");

export const company = organizationSchema
  .table(
    "company",
    {
      workspaceId: uuid("workspace_id").primaryKey().notNull(),
      legalName: text("legal_name").notNull(),
      taxId: text("tax_id"),
      legalForm: text("legal_form").notNull(),
      taxCondition: text("tax_condition").notNull(),
      salesVatRate: exactRateColumn("sales_vat_rate"),
      issuesInvoiceA: boolean("issues_invoice_a").notNull(),
      issuesInvoiceB: boolean("issues_invoice_b").notNull(),
      receivesInvoiceType: text("receives_invoice_type").notNull(),
      supplierVatComputable: boolean("supplier_vat_computable").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      foreignKey({
        name: "company_workspace_fk",
        columns: [table.workspaceId],
        foreignColumns: [workspace.id],
      }),
      check("company_legal_form_srl", sql`${table.legalForm} = 'srl'`),
      check("company_tax_condition_ri", sql`${table.taxCondition} = 'responsable_inscripto'`),
      check("company_sales_vat_rate", sql`${table.salesVatRate} = 0.21`),
      check("company_issues_invoice_a", sql`${table.issuesInvoiceA} = true`),
      check("company_issues_invoice_b", sql`${table.issuesInvoiceB} = true`),
      check("company_receives_invoice_c", sql`${table.receivesInvoiceType} = 'C'`),
      check("company_supplier_vat_not_computable", sql`${table.supplierVatComputable} = false`),
      check(
        "company_tax_id_format",
        sql`${table.taxId} IS NULL OR ${table.taxId} ~ '^[0-9]{2}-[0-9]{8}-[0-9]$'`,
      ),
      tenantWorkspacePolicy("company_workspace"),
    ],
  )
  .enableRLS();

export const party = partiesSchema
  .table(
    "party",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      displayName: text("display_name").notNull(),
      taxId: text("tax_id"),
      status: text("status").notNull().default("active"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      foreignKey({
        name: "party_workspace_fk",
        columns: [table.workspaceId],
        foreignColumns: [workspace.id],
      }),
      uniqueIndex("party_tax_id_workspace_uq")
        .on(table.workspaceId, table.taxId)
        .where(sql`${table.taxId} IS NOT NULL`),
      check("party_status_check", sql`${table.status} IN ('active', 'inactive')`),
      tenantWorkspacePolicy("party_workspace"),
    ],
  )
  .enableRLS();

export const customer = partiesSchema
  .table(
    "customer",
    {
      workspaceId: uuid("workspace_id").notNull(),
      partyId: uuid("party_id").notNull(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.partyId),
      tenantOwnedForeignKey({
        name: "customer_party_fk",
        workspaceId: table.workspaceId,
        parentId: table.partyId,
        foreignWorkspaceId: party.workspaceId,
        foreignId: party.id,
      }),
      tenantWorkspacePolicy("customer_workspace"),
    ],
  )
  .enableRLS();

export const seller = partiesSchema
  .table(
    "seller",
    {
      workspaceId: uuid("workspace_id").notNull(),
      partyId: uuid("party_id").notNull(),
      userId: uuid("user_id"),
      // Percent of the confirmed sale net, 0 to 100, at most two decimal places.
      // Zero is the default so an unconfigured seller does not accrue commission.
      commissionRate: numeric("commission_rate", { mode: "string" }).notNull().default("0"),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.partyId),
      tenantOwnedForeignKey({
        name: "seller_party_fk",
        workspaceId: table.workspaceId,
        parentId: table.partyId,
        foreignWorkspaceId: party.workspaceId,
        foreignId: party.id,
      }),
      uniqueIndex("seller_user_workspace_uq")
        .on(table.workspaceId, table.userId)
        .where(sql`${table.userId} IS NOT NULL`),
      check(
        "seller_commission_rate",
        sql`${table.commissionRate} >= 0 AND ${table.commissionRate} <= 100`,
      ),
      tenantWorkspacePolicy("seller_workspace"),
    ],
  )
  .enableRLS();

export const supplier = partiesSchema
  .table(
    "supplier",
    {
      workspaceId: uuid("workspace_id").notNull(),
      partyId: uuid("party_id").notNull(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.partyId),
      tenantOwnedForeignKey({
        name: "supplier_party_fk",
        workspaceId: table.workspaceId,
        parentId: table.partyId,
        foreignWorkspaceId: party.workspaceId,
        foreignId: party.id,
      }),
      tenantWorkspacePolicy("supplier_workspace"),
    ],
  )
  .enableRLS();

export const partner = partiesSchema
  .table(
    "partner",
    {
      workspaceId: uuid("workspace_id").notNull(),
      partyId: uuid("party_id").notNull(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.partyId),
      tenantOwnedForeignKey({
        name: "partner_party_fk",
        workspaceId: table.workspaceId,
        parentId: table.partyId,
        foreignWorkspaceId: party.workspaceId,
        foreignId: party.id,
      }),
      tenantWorkspacePolicy("partner_workspace"),
    ],
  )
  .enableRLS();

export const financialAccount = treasurySchema
  .table(
    "financial_account",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      name: text("name").notNull(),
      kind: text("kind").notNull(),
      currency: currencyColumn(),
      includedInCash: boolean("included_in_cash").notNull(),
      movesCash: boolean("moves_cash").notNull(),
      status: text("status").notNull().default("active"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      foreignKey({
        name: "financial_account_workspace_fk",
        columns: [table.workspaceId],
        foreignColumns: [workspace.id],
      }),
      uniqueIndex("financial_account_name_workspace_uq").on(table.workspaceId, table.name),
      check("financial_account_kind_check", sql`${table.kind} IN ('bank', 'cash', 'canje')`),
      check("financial_account_status_check", sql`${table.status} IN ('active', 'inactive')`),
      check(
        "financial_account_cash_participation",
        sql`(
          (${table.kind} IN ('bank', 'cash') AND ${table.movesCash} = true)
          OR
          (${table.kind} = 'canje' AND ${table.movesCash} = false AND ${table.includedInCash} = false)
        )`,
      ),
      tenantWorkspacePolicy("financial_account_workspace"),
    ],
  )
  .enableRLS();
