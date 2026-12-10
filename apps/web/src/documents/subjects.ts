import { formatDay } from "../dashboard/range.js";
import { loadCommissionPayments } from "../commissions/load.js";
import { loadExpensePayments, loadExpenses } from "../expenses/load.js";
import { formatArsMinor } from "../money/format-ars.js";
import { loadCollections, loadSales } from "../sales/load.js";
import type { DocumentClassification, DocumentSubjectType } from "./types.js";

export type SubjectOption = { id: string; label: string };

const INSTRUMENT_LABEL = {
  cash: "Efectivo",
  transfer: "Transferencia",
  check: "Cheque",
  canje: "Canje",
} as const;

/** Operations the API lists. The identifier can still be typed when a row is missing. */
export async function loadSubjectOptions(type: DocumentSubjectType): Promise<SubjectOption[]> {
  if (type === "sale") {
    const sales = await loadSales();
    return sales.status === "ok"
      ? sales.data.map((sale) => ({
          id: sale.saleId,
          label: `${formatDay(sale.saleDate)} · ${sale.description} · ${formatArsMinor(sale.totalAmountMinor)}`,
        }))
      : [];
  }
  if (type === "expense") {
    const expenses = await loadExpenses();
    return expenses.status === "ok"
      ? expenses.data.map((expense) => ({
          id: expense.expenseId,
          label: `${formatDay(expense.expenseDate)} · ${expense.description} · ${formatArsMinor(expense.totalAmountMinor)}`,
        }))
      : [];
  }
  if (type === "collection") {
    const collections = await loadCollections();
    return collections.status === "ok"
      ? collections.data.map((row) => ({
          id: row.collectionId,
          label: `${formatDay(row.collectionDate)} · ${INSTRUMENT_LABEL[row.instrument]} · ${row.customerName} · ${formatArsMinor(row.amountMinor)}`,
        }))
      : [];
  }
  if (type === "payment") {
    const payments = await loadExpensePayments();
    return payments.status === "ok"
      ? payments.data.map((row) => ({
          id: row.paymentId,
          label: `${formatDay(row.paymentDate)} · ${row.supplierName} · ${row.expenseLabel} · ${formatArsMinor(row.amountMinor)}`,
        }))
      : [];
  }
  const payments = await loadCommissionPayments();
  return payments.status === "ok"
    ? payments.data.map((row) => ({
        id: row.paymentId,
        label: `${formatDay(row.paymentDate)} · ${row.sellerName} · ${row.saleLabel} · ${formatArsMinor(row.amountMinor)}`,
      }))
    : [];
}

/** What a file most likely documents, given how it was classified. */
export function suggestedSubject(
  classification: DocumentClassification,
  admin: boolean,
): "expense" | "collection" | "payment" {
  if (classification === "transfer_receipt") {
    return admin ? "collection" : "payment";
  }
  return "expense";
}
