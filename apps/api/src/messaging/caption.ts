/**
 * Caption of a photo or a file sent by Telegram ($0, no model). "Cobro Clínica
 * Modelo $300.000", "EPEC luz $85k" or "cheque Café Central $180k" prefill the
 * chat flows so the bot does not ask what the user already wrote.
 */
import { pickAmount } from "./sale-text.js";

export type CaptionIntent = "collection" | "check" | "expense" | "sale";

export type CaptionHints = {
  readonly intent: CaptionIntent | null;
  readonly amountMinor: string | null;
  /** The other party: customer for a collection or a check, supplier or concept for an expense. */
  readonly counterparty: string | null;
};

const EMPTY: CaptionHints = { intent: null, amountMinor: null, counterparty: null };
const W = (body: string) => new RegExp(`(?<![\\p{L}\\d])(?:${body})(?![\\p{L}\\d])`, "iu");
const CHECK = W("cheques?|e-?cheqs?|echeqs?");
const COLLECTION = W(
  "cobros?|cobr[eé]|cobramos|cobranza|me transfirieron|nos transfirieron|transfirieron|me pagaron|nos pagaron|recib[ií]|recibimos|pag[oó] el cliente",
);
const EXPENSE = W(
  "pagu[eé]|pagamos|pago de|pago|gast[eé]|gastamos|gastos?|compr[eé]|compramos|compra|abonamos|abon[eé]",
);
const SALE = W("vend[ií]|vendimos|ventas?|factura emitida|facturamos|factur[eé]");
const NOISE = new RegExp(
  "(?<![\\p{L}\\d])(?:cobros?|cobr[eé]|cobramos|cobranza|cheques?|e-?cheqs?|echeqs?|transferencias?|transf|me transfirieron|nos transfirieron|transfirieron|me pagaron|nos pagaron|recib[ií]|recibimos|pagu[eé]|pagamos|pago|gast[eé]|gastamos|gastos?|compr[eé]|compramos|compra|abonamos|abon[eé]|vend[ií]|vendimos|ventas?|ars|pesos)(?![\\p{L}\\d])",
  "giu",
);
const CONNECTORS = /^(?:(?:de|del|a|al|en|por|para|con|el|la|los|las|un|una)\s+)+/iu;

export function parseCaption(caption: string | null | undefined): CaptionHints {
  const text = (caption ?? "").replace(/\s+/g, " ").trim();
  if (text === "") {
    return EMPTY;
  }
  const amount = pickAmount(text);
  let rest = amount === null ? text : `${text.slice(0, amount.start)} ${text.slice(amount.end)}`;
  rest = rest
    .replace(NOISE, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,.:;\-–]+/, "")
    .replace(CONNECTORS, "")
    .replace(/[\s,.:;\-–]+$/, "")
    .trim();
  return {
    intent: intentOf(text),
    amountMinor: amount === null || amount.minor <= 0n ? null : amount.minor.toString(),
    counterparty: rest === "" ? null : rest.slice(0, 120),
  };
}

function intentOf(text: string): CaptionIntent | null {
  const expense = EXPENSE.test(text);
  if (CHECK.test(text) && !expense) {
    return "check";
  }
  if (COLLECTION.test(text)) {
    return "collection";
  }
  if (expense) {
    return "expense";
  }
  if (SALE.test(text)) {
    return "sale";
  }
  return null;
}
