/**
 * callback_data for inline buttons (Telegram limit: 64 bytes).
 *
 * Format: `<code>:<conversation uuid>[:<index>]`. The uuid is the full id of the
 * conversation (36 characters), so a button always points at exactly one row. The
 * index selects an option stored in that conversation's draft, never a value the
 * client sends. A callback is only trusted after the conversation is read back
 * and checked against the chat and the linked user.
 */

export const CALLBACK_CODES = [
  "ck", // pick a customer option (index)
  "cn", // create the typed customer
  "bp", // billing: pending_invoice (Con factura)
  "bn", // billing: no_invoice (Sin factura)
  "sl", // pick a seller option (index)
  "an", // anular the sale this chat created
  "cb", // switch pending_invoice <-> no_invoice on that sale
  "dm", // receipt: match an invoice candidate (index)
  "dz", // receipt: create an invoiced sale from the receipt
  "dv", // receipt: es una venta
  "dg", // receipt: es un gasto
  "dx", // receipt: cambiar a venta (from gasto)
  "du", // receipt: deshacer the match
  "da", // receipt: anular the invoiced sale created from the receipt
  "pa", // expense: who paid (account or partner option, index)
  "fx", // expense: link a fixed expense expected this month (index)
  "fv", // expense: keep it variable
  "xa", // expense: anular the expense this chat created
  "xv", // expense: es una venta (anular and treat as a sale)
  "xf", // expense: marcar como fijo
  "dc", // receipt: cobro de venta (transfer)
  "dk", // receipt: es un cheque recibido
  "cs", // collection: pick a pending sale (index)
  "cc", // collection: pick the bank account (index)
  "ka", // collection: anular the collection this chat recorded
] as const;

export type CallbackCode = (typeof CALLBACK_CODES)[number];

export type DecodedCallback = {
  readonly code: CallbackCode;
  readonly conversationId: string;
  readonly index: number | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const CALLBACK_DATA_LIMIT = 64;

export function encodeCallback(code: CallbackCode, conversationId: string, index?: number): string {
  if (!UUID.test(conversationId)) {
    throw new Error("callback conversation id must be a uuid");
  }
  if (index !== undefined && (!Number.isInteger(index) || index < 0 || index > 99)) {
    throw new Error("callback index must be between 0 and 99");
  }
  const value =
    index === undefined ? `${code}:${conversationId}` : `${code}:${conversationId}:${index}`;
  if (Buffer.byteLength(value, "utf8") > CALLBACK_DATA_LIMIT) {
    throw new Error("callback data exceeds the Telegram limit");
  }
  return value;
}

/** Returns null for anything that is not one of our buttons. */
export function decodeCallback(data: string): DecodedCallback | null {
  const parts = data.split(":");
  if (parts.length < 2 || parts.length > 3) {
    return null;
  }
  const [code, conversationId, rawIndex] = parts;
  if (!(CALLBACK_CODES as readonly string[]).includes(code ?? "")) {
    return null;
  }
  if (conversationId === undefined || !UUID.test(conversationId)) {
    return null;
  }
  if (rawIndex === undefined) {
    return { code: code as CallbackCode, conversationId, index: null };
  }
  if (!/^\d{1,2}$/.test(rawIndex)) {
    return null;
  }
  return { code: code as CallbackCode, conversationId, index: Number(rawIndex) };
}
