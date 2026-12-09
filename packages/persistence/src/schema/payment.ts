import { sql } from "drizzle-orm";
import { bigint, check, date, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { expense } from "./expense.js";
import { financialAccount, supplier, treasurySchema } from "./master-data.js";
import { currencyColumn } from "./money-columns.js";
import { reconciliationSchema } from "./reconciliation.js";
import { tenantWorkspacePolicy } from "./rls.js";
import { tenantOwnedForeignKey, tenantOwnedPrimaryKey } from "./tenant-owned.js";

/**
 * Payment and its expense allocation (EP-14-013, VS-04).
 * Bank and cash write one outgoing movement for the full amount on
 * treasury.cash_movement. Only an allocation reduces the payable.
 * The unallocated remainder is supplier credit. Canje is not a payment account.
 * Transfers and partner withdrawals are not in this slice.
 */

export const payment = treasurySchema
  .table(
    "payment",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      supplierPartyId: uuid("supplier_party_id").notNull(),
      financialAccountId: uuid("financial_account_id").notNull(),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      paymentDate: date("payment_date", { mode: "string" }).notNull(),
      note: text("note"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "payment_supplier_fk",
        workspaceId: table.workspaceId,
        parentId: table.supplierPartyId,
        foreignWorkspaceId: supplier.workspaceId,
        foreignId: supplier.partyId,
      }),
      tenantOwnedForeignKey({
        name: "payment_account_fk",
        workspaceId: table.workspaceId,
        parentId: table.financialAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      check("payment_amount_positive", sql`${table.amountMinor} > 0`),
      tenantWorkspacePolicy("payment_workspace"),
    ],
  )
  .enableRLS();

export const paymentExpenseAllocation = reconciliationSchema
  .table(
    "payment_expense_allocation",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      paymentId: uuid("payment_id").notNull(),
      expenseId: uuid("expense_id").notNull(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "payment_allocation_payment_fk",
        workspaceId: table.workspaceId,
        parentId: table.paymentId,
        foreignWorkspaceId: payment.workspaceId,
        foreignId: payment.id,
      }),
      tenantOwnedForeignKey({
        name: "payment_allocation_expense_fk",
        workspaceId: table.workspaceId,
        parentId: table.expenseId,
        foreignWorkspaceId: expense.workspaceId,
        foreignId: expense.id,
      }),
      uniqueIndex("payment_allocation_expense_uq").on(
        table.workspaceId,
        table.paymentId,
        table.expenseId,
      ),
      check("payment_allocation_amount_positive", sql`${table.amountMinor} > 0`),
      tenantWorkspacePolicy("payment_allocation_workspace"),
    ],
  )
  .enableRLS();
