import { loadChecks } from "../checks/load.js";
import { formatDay } from "../dashboard/range.js";
import { loadExpenses } from "../expenses/load.js";
import { formatArsMinor } from "../money/format-ars.js";
import { loadSales } from "../sales/load.js";
import type { DocumentClassification, DocumentSubjectType } from "./types.js";

export type SubjectOption = { id: string; label: string };

/**
 * Operations the API can list today. Collections only come through their checks, and payments
 * have no list, so both can still need the identifier typed by hand.
 */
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
    const checks = await loadChecks("");
    return checks.status === "ok"
      ? checks.data.map((check) => ({
          id: check.collectionId,
          label: `Cheque ${check.checkNumber} · ${check.saleLabel} · ${formatArsMinor(check.amountMinor)}`,
        }))
      : [];
  }
  return [];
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
