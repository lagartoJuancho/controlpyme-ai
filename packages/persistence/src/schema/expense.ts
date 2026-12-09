import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { supplier } from "./master-data.js";
import { amountMinorColumn, currencyColumn } from "./money-columns.js";
import { tenantWorkspacePolicy } from "./rls.js";
import { tenantOwnedForeignKey, tenantOwnedPrimaryKey } from "./tenant-owned.js";

/**
 * Confirmed expense and its payable snapshot (EP-14-012, VS-03).
 *
 * Invoice A stores the entered net and VAT. The economic expense is the net and
 * the payable is net plus VAT. That VAT is a computable credit. Invoice C stores
 * the entered total as both the economic expense and the payable, with VAT zero
 * and not computable. No purchase VAT rate is assumed. Perceptions, withholdings
 * and an invoice document are absent. Confirming an expense does not move cash.
 * payment_state stays "pending": the live balance is the total minus allocations.
 */

export const expensesSchema = pgSchema("expenses");

export const expense = expensesSchema
  .table(
    "expense",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      supplierPartyId: uuid("supplier_party_id").notNull(),
      description: text("description").notNull(),
      category: text("category"),
      expenseDate: date("expense_date", { mode: "string" }).notNull(),
      dueDate: date("due_date", { mode: "string" }).notNull(),
      expectedPaymentDate: date("expected_payment_date", { mode: "string" }).notNull(),
      currency: currencyColumn(),
      invoiceKind: text("invoice_kind").notNull(),
      vatComputable: boolean("vat_computable").notNull(),
      netAmountMinor: amountMinorColumn("net_amount_minor"),
      vatAmountMinor: amountMinorColumn("vat_amount_minor"),
      totalAmountMinor: amountMinorColumn("total_amount_minor"),
      paymentState: text("payment_state").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "expense_supplier_fk",
        workspaceId: table.workspaceId,
        parentId: table.supplierPartyId,
        foreignWorkspaceId: supplier.workspaceId,
        foreignId: supplier.partyId,
      }),
      check("expense_invoice_kind", sql`${table.invoiceKind} IN ('A', 'C')`),
      check(
        "expense_invoice_treatment",
        sql`(
          (${table.invoiceKind} = 'A' AND ${table.vatComputable} = true AND ${table.netAmountMinor} > 0 AND ${table.vatAmountMinor} >= 0 AND ${table.totalAmountMinor} = ${table.netAmountMinor} + ${table.vatAmountMinor})
          OR
          (${table.invoiceKind} = 'C' AND ${table.vatComputable} = false AND ${table.vatAmountMinor} = 0 AND ${table.netAmountMinor} = ${table.totalAmountMinor} AND ${table.totalAmountMinor} > 0)
        )`,
      ),
      check("expense_payment_pending", sql`${table.paymentState} = 'pending'`),
      tenantWorkspacePolicy("expense_workspace"),
    ],
  )
  .enableRLS();

export const payable = expensesSchema
  .table(
    "payable",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      expenseId: uuid("expense_id").notNull(),
      currency: currencyColumn(),
      originalAmountMinor: amountMinorColumn("original_amount_minor"),
      paidAmountMinor: bigint("paid_amount_minor", { mode: "bigint" }).notNull(),
      openAmountMinor: amountMinorColumn("open_amount_minor"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "payable_expense_fk",
        workspaceId: table.workspaceId,
        parentId: table.expenseId,
        foreignWorkspaceId: expense.workspaceId,
        foreignId: expense.id,
      }),
      uniqueIndex("payable_expense_workspace_uq").on(table.workspaceId, table.expenseId),
      check("payable_original_positive", sql`${table.originalAmountMinor} > 0`),
      check(
        "payable_unpaid",
        sql`${table.paidAmountMinor} = 0 AND ${table.openAmountMinor} = ${table.originalAmountMinor}`,
      ),
      tenantWorkspacePolicy("payable_workspace"),
    ],
  )
  .enableRLS();
