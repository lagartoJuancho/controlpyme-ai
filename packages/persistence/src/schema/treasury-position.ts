import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  numeric,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { financialAccount, partner, treasurySchema } from "./master-data.js";
import { currencyColumn } from "./money-columns.js";
import { tenantWorkspacePolicy } from "./rls.js";
import { tenantOwnedForeignKey, tenantOwnedPrimaryKey } from "./tenant-owned.js";

/**
 * Opening balances, partner withdrawals and internal transfers (EP-14-013, VS-05).
 *
 * These confirmed movements live beside treasury.cash_movement. The collection
 * and payment check on that table cannot be rewritten without dropping it.
 * Account balance and consolidated cash sum both tables. An opening balance is
 * not period income. A withdrawal is not an expense. A transfer writes both
 * legs in one command. A withdrawal may store the blue-dollar quote entered
 * for that date and the USD cents calculated from it. Capital contributions
 * are outside the MVP.
 */

export const openingBalance = treasurySchema
  .table(
    "opening_balance",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      financialAccountId: uuid("financial_account_id").notNull(),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      balanceDate: date("balance_date", { mode: "string" }).notNull(),
      provenance: text("provenance").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "opening_balance_account_fk",
        workspaceId: table.workspaceId,
        parentId: table.financialAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      uniqueIndex("opening_balance_account_uq").on(table.workspaceId, table.financialAccountId),
      check("opening_balance_amount_positive", sql`${table.amountMinor} > 0`),
      tenantWorkspacePolicy("opening_balance_workspace"),
    ],
  )
  .enableRLS();

export const partnerWithdrawal = treasurySchema
  .table(
    "partner_withdrawal",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      partnerPartyId: uuid("partner_party_id").notNull(),
      financialAccountId: uuid("financial_account_id").notNull(),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      withdrawalDate: date("withdrawal_date", { mode: "string" }).notNull(),
      blueRateArsPerUsd: numeric("blue_rate_ars_per_usd", { mode: "string" }),
      usdAmountMinor: bigint("usd_amount_minor", { mode: "bigint" }),
      reference: text("reference"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "partner_withdrawal_partner_fk",
        workspaceId: table.workspaceId,
        parentId: table.partnerPartyId,
        foreignWorkspaceId: partner.workspaceId,
        foreignId: partner.partyId,
      }),
      tenantOwnedForeignKey({
        name: "partner_withdrawal_account_fk",
        workspaceId: table.workspaceId,
        parentId: table.financialAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      check("partner_withdrawal_amount_positive", sql`${table.amountMinor} > 0`),
      check(
        "partner_withdrawal_blue_quote",
        sql`(
          (${table.blueRateArsPerUsd} IS NULL AND ${table.usdAmountMinor} IS NULL)
          OR
          (${table.blueRateArsPerUsd} > 0 AND ${table.usdAmountMinor} >= 0)
        )`,
      ),
      tenantWorkspacePolicy("partner_withdrawal_workspace"),
    ],
  )
  .enableRLS();

export const accountTransfer = treasurySchema
  .table(
    "account_transfer",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      sourceAccountId: uuid("source_account_id").notNull(),
      destinationAccountId: uuid("destination_account_id").notNull(),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      transferDate: date("transfer_date", { mode: "string" }).notNull(),
      reference: text("reference"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "account_transfer_source_fk",
        workspaceId: table.workspaceId,
        parentId: table.sourceAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      tenantOwnedForeignKey({
        name: "account_transfer_destination_fk",
        workspaceId: table.workspaceId,
        parentId: table.destinationAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      check("account_transfer_amount_positive", sql`${table.amountMinor} > 0`),
      check(
        "account_transfer_distinct_accounts",
        sql`${table.sourceAccountId} <> ${table.destinationAccountId}`,
      ),
      tenantWorkspacePolicy("account_transfer_workspace"),
    ],
  )
  .enableRLS();

/**
 * Partner reimbursement (EP-14-013 follow-up, Bloque 1B). The company repays a
 * partner for an expense that partner paid out of pocket. It is a real outgoing
 * cash movement and lowers the debt owed to that partner. It never creates an
 * expense, so it does not change the monthly economic result.
 */
export const partnerReimbursement = treasurySchema
  .table(
    "partner_reimbursement",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      partnerPartyId: uuid("partner_party_id").notNull(),
      financialAccountId: uuid("financial_account_id").notNull(),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      reimbursedOn: date("reimbursed_on", { mode: "string" }).notNull(),
      note: text("note"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "partner_reimbursement_partner_fk",
        workspaceId: table.workspaceId,
        parentId: table.partnerPartyId,
        foreignWorkspaceId: partner.workspaceId,
        foreignId: partner.partyId,
      }),
      tenantOwnedForeignKey({
        name: "partner_reimbursement_account_fk",
        workspaceId: table.workspaceId,
        parentId: table.financialAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      check("partner_reimbursement_amount_positive", sql`${table.amountMinor} > 0`),
      check("partner_reimbursement_currency", sql`${table.currency} = 'ARS'`),
      check(
        "partner_reimbursement_note",
        sql`${table.note} IS NULL OR length(btrim(${table.note})) BETWEEN 1 AND 200`,
      ),
      tenantWorkspacePolicy("partner_reimbursement_workspace"),
    ],
  )
  .enableRLS();

export const cashPositionMovement = treasurySchema
  .table(
    "cash_position_movement",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      financialAccountId: uuid("financial_account_id").notNull(),
      direction: text("direction").notNull(),
      currency: currencyColumn(),
      amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
      movementDate: date("movement_date", { mode: "string" }).notNull(),
      openingBalanceId: uuid("opening_balance_id"),
      partnerWithdrawalId: uuid("partner_withdrawal_id"),
      accountTransferId: uuid("account_transfer_id"),
      partnerReimbursementId: uuid("partner_reimbursement_id"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "cash_position_account_fk",
        workspaceId: table.workspaceId,
        parentId: table.financialAccountId,
        foreignWorkspaceId: financialAccount.workspaceId,
        foreignId: financialAccount.id,
      }),
      tenantOwnedForeignKey({
        name: "cash_position_opening_fk",
        workspaceId: table.workspaceId,
        parentId: table.openingBalanceId,
        foreignWorkspaceId: openingBalance.workspaceId,
        foreignId: openingBalance.id,
      }),
      tenantOwnedForeignKey({
        name: "cash_position_withdrawal_fk",
        workspaceId: table.workspaceId,
        parentId: table.partnerWithdrawalId,
        foreignWorkspaceId: partnerWithdrawal.workspaceId,
        foreignId: partnerWithdrawal.id,
      }),
      tenantOwnedForeignKey({
        name: "cash_position_reimbursement_fk",
        workspaceId: table.workspaceId,
        parentId: table.partnerReimbursementId,
        foreignWorkspaceId: partnerReimbursement.workspaceId,
        foreignId: partnerReimbursement.id,
      }),
      tenantOwnedForeignKey({
        name: "cash_position_transfer_fk",
        workspaceId: table.workspaceId,
        parentId: table.accountTransferId,
        foreignWorkspaceId: accountTransfer.workspaceId,
        foreignId: accountTransfer.id,
      }),
      uniqueIndex("cash_position_opening_uq").on(table.workspaceId, table.openingBalanceId),
      uniqueIndex("cash_position_withdrawal_uq").on(table.workspaceId, table.partnerWithdrawalId),
      uniqueIndex("cash_position_reimbursement_uq").on(
        table.workspaceId,
        table.partnerReimbursementId,
      ),
      uniqueIndex("cash_position_transfer_direction_uq").on(
        table.workspaceId,
        table.accountTransferId,
        table.direction,
      ),
      check("cash_position_direction", sql`${table.direction} IN ('in', 'out')`),
      check("cash_position_amount_positive", sql`${table.amountMinor} > 0`),
      check(
        "cash_position_one_source",
        sql`(
          (${table.openingBalanceId} IS NOT NULL AND ${table.partnerWithdrawalId} IS NULL AND ${table.accountTransferId} IS NULL AND ${table.partnerReimbursementId} IS NULL AND ${table.direction} = 'in')
          OR
          (${table.partnerWithdrawalId} IS NOT NULL AND ${table.openingBalanceId} IS NULL AND ${table.accountTransferId} IS NULL AND ${table.partnerReimbursementId} IS NULL AND ${table.direction} = 'out')
          OR
          (${table.accountTransferId} IS NOT NULL AND ${table.openingBalanceId} IS NULL AND ${table.partnerWithdrawalId} IS NULL AND ${table.partnerReimbursementId} IS NULL)
          OR
          (${table.partnerReimbursementId} IS NOT NULL AND ${table.openingBalanceId} IS NULL AND ${table.partnerWithdrawalId} IS NULL AND ${table.accountTransferId} IS NULL AND ${table.direction} = 'out')
        )`,
      ),
      tenantWorkspacePolicy("cash_position_workspace"),
    ],
  )
  .enableRLS();
