/**
 * Who may do what from Telegram (Bloque 2A). The web keeps its own guards. These
 * lists only widen the Telegram path where the feature needs it, and each list
 * is passed explicitly to the domain command it guards.
 *
 * - LINK_AND_RECEIVE: link the chat and send receipts. SELLER may send receipts.
 * - SALE_TEXT: create a sale from free text. A SELLER only for their own seller party.
 * - SALE_CHANGE: anular or change the billing of a sale this chat created.
 * - RECEIPT_TRIAGE: match a receipt with an invoice, create an invoiced sale from
 *   a receipt, undo a match, or classify it as a sale or an expense. ACCOUNTANT
 *   belongs here: the accountant sends the invoices the company issued.
 */
export const LINK_AND_RECEIVE_ROLES = [
  "ADMIN",
  "OPERATOR",
  "OWNER",
  "SELLER",
  "ACCOUNTANT",
] as const;
export const SALE_TEXT_ROLES = ["ADMIN", "OPERATOR", "SELLER"] as const;
export const SALE_CHANGE_ROLES = ["ADMIN", "OPERATOR", "SELLER", "ACCOUNTANT"] as const;
export const RECEIPT_TRIAGE_ROLES = ["ADMIN", "OPERATOR", "ACCOUNTANT"] as const;

/** Bloque 2B: register an expense already paid, from a receipt or from text. */
export const EXPENSE_ROLES = ["ADMIN", "OPERATOR", "ACCOUNTANT"] as const;

export function canCreateExpense(role: string): boolean {
  return (EXPENSE_ROLES as readonly string[]).includes(role);
}

/** Bloque 2B: record a collection (transfer or check). SELLER keeps the web path. */
export const COLLECTION_ROLES = ["ADMIN", "OPERATOR", "ACCOUNTANT"] as const;

export function canRecordCollection(role: string): boolean {
  return (COLLECTION_ROLES as readonly string[]).includes(role);
}

export type TelegramRole = "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT";

export function canCreateSaleText(role: string): boolean {
  return (SALE_TEXT_ROLES as readonly string[]).includes(role);
}

export function canChangeSale(role: string): boolean {
  return (SALE_CHANGE_ROLES as readonly string[]).includes(role);
}

export function canTriageReceipt(role: string): boolean {
  return (RECEIPT_TRIAGE_ROLES as readonly string[]).includes(role);
}

/** Roles that may answer a sale creation with a seller: they pick it or are one. */
export function isSellerRole(role: string): boolean {
  return role === "SELLER";
}
