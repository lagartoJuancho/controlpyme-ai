/**
 * Deterministic receipt extraction (D-AI-045, D-AI-046, D-AI-060, D-SCOPE-011).
 *
 * A local AFIP/ARCA PDF parser reads embedded text. Arithmetic mismatches stay
 * as conflicts. A CUIT matches an existing party or stays unknown. Nothing here
 * creates a party or a financial movement.
 */
import { inflateSync } from "node:zlib";

export const EXTRACTION_SCHEMA_VERSION = "AI-SCHEMA-INVOICE-001" as const;
export const LOCAL_PIPELINE_VERSION = "afip-pdf-local-1" as const;

export type ExtractionDocumentKind = "invoice" | "transfer" | "receipt" | "unknown";
export type ExtractorKind = "afip_pdf_local" | "openai_compatible";

export type ExtractedDocumentFields = {
  readonly voucherType: string | null;
  readonly pointOfSale: string | null;
  readonly voucherNumber: string | null;
  readonly issueDate: string | null;
  readonly issuerName: string | null;
  readonly issuerCuit: string | null;
  readonly recipientName: string | null;
  readonly recipientCuit: string | null;
  readonly currency: "ARS" | null;
  readonly netAmountMinor: string | null;
  readonly vatAmountMinor: string | null;
  readonly totalAmountMinor: string | null;
  readonly cae: string | null;
  readonly caeDueDate: string | null;
  readonly concept: string | null;
  readonly direction: "issued" | "received" | null;
};

export type ExtractionConflict = {
  readonly code: "net_vat_total_mismatch" | "ambiguous_party";
  readonly netAmountMinor?: string;
  readonly vatAmountMinor?: string;
  readonly totalAmountMinor?: string;
};

export type PartyTaxId = {
  readonly partyId: string;
  readonly taxId: string | null;
};

const VOUCHER_CODES: Readonly<Record<string, string>> = {
  "1": "A",
  "01": "A",
  "001": "A",
  "2": "ND",
  "02": "ND",
  "002": "ND",
  "3": "NC",
  "03": "NC",
  "003": "NC",
  "6": "B",
  "06": "B",
  "006": "B",
  "7": "ND",
  "07": "ND",
  "007": "ND",
  "8": "NC",
  "08": "NC",
  "008": "NC",
  "11": "C",
  "011": "C",
  "12": "ND",
  "012": "ND",
  "13": "NC",
  "013": "NC",
};

export function emptyExtractedFields(): ExtractedDocumentFields {
  return {
    voucherType: null,
    pointOfSale: null,
    voucherNumber: null,
    issueDate: null,
    issuerName: null,
    issuerCuit: null,
    recipientName: null,
    recipientCuit: null,
    currency: null,
    netAmountMinor: null,
    vatAmountMinor: null,
    totalAmountMinor: null,
    cae: null,
    caeDueDate: null,
    concept: null,
    direction: null,
  };
}

export function normalizeCuit(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const digits = value.replace(/\D/g, "");
  return digits.length === 11 ? digits : null;
}

export function formatCuit(digits: string): string {
  return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`;
}

/** Embedded text of a digital PDF. A scan with no text operators returns "". */
export function extractPdfText(bytes: Uint8Array): string {
  const source = Buffer.from(bytes).toString("latin1");
  const pieces: string[] = [];
  const streams = /stream\r?\n([\s\S]*?)endstream/g;
  for (const match of source.matchAll(streams)) {
    const raw = (match[1] ?? "").replace(/\r?\n$/, "");
    const header = source.slice(Math.max(0, match.index - 400), match.index);
    let decoded = raw;
    if (header.includes("/FlateDecode")) {
      try {
        decoded = inflateSync(Buffer.from(raw, "latin1")).toString("latin1");
      } catch {
        continue;
      }
    }
    const text = textFromContent(decoded);
    if (text.trim() !== "") {
      pieces.push(text);
    }
  }
  return pieces.join("\n");
}

export function parseAfipInvoiceText(text: string): ExtractedDocumentFields | null {
  const folded = fold(text);
  if (!hasUsefulText(folded) || !/(AFIP|ARCA|CAE|FACTURA|COMPROBANTE AUTORIZADO)/.test(folded)) {
    return null;
  }
  const voucherType = voucherTypeOf(folded);
  const issueDate = labeledDate(folded, /FECHA DE EMISION:?\s*(\d{2}\/\d{2}\/\d{4})/);
  const totalAmountMinor = labeledMinor(folded, /IMPORTE TOTAL:?\s*\$?\s*(\d[\d.]*,\d{2})/);
  const cuits = [...folded.matchAll(/\b(\d{2})-?(\d{8})-?(\d)\b/g)].map((match) =>
    formatCuit(`${match[1]}${match[2]}${match[3]}`),
  );
  if (
    voucherType === null ||
    issueDate === null ||
    totalAmountMinor === null ||
    cuits.length === 0
  ) {
    return null;
  }
  const salePoint = folded.match(/PUNTO DE VENTA:?\s*(\d{1,5})/);
  const number = folded.match(/COMP\.?\s*NRO\.?:?\s*(\d{1,8})/);
  const combined = folded.match(/\b(\d{4,5})\s*-\s*(\d{8})\b/);
  const names = labeledNames(text);
  const cae = folded.match(/\bCAE:?\s*(\d{14})\b/);
  return {
    ...emptyExtractedFields(),
    voucherType,
    pointOfSale: salePoint?.[1] ?? combined?.[1] ?? null,
    voucherNumber: number?.[1] ?? combined?.[2] ?? null,
    issueDate,
    issuerName: names[0] ?? null,
    issuerCuit: cuits[0] ?? null,
    recipientName: names[1] ?? null,
    recipientCuit: cuits[1] ?? null,
    currency: "ARS",
    netAmountMinor: labeledMinor(folded, /IMPORTE NETO GRAVADO:?\s*\$?\s*(\d[\d.]*,\d{2})/),
    vatAmountMinor: labeledMinor(folded, /IVA(?:\s*21\s*%)?:?\s*\$?\s*(\d[\d.]*,\d{2})/),
    totalAmountMinor,
    cae: cae?.[1] ?? null,
    caeDueDate: labeledDate(folded, /VTO\.?\s*(?:DE\s*)?CAE:?\s*(\d{2}\/\d{2}\/\d{4})/),
    concept: null,
    direction: null,
  };
}

export function arithmeticConflicts(fields: ExtractedDocumentFields): ExtractionConflict[] {
  const net = minorOrNull(fields.netAmountMinor);
  const vat = minorOrNull(fields.vatAmountMinor);
  const total = minorOrNull(fields.totalAmountMinor);
  if (net === null || vat === null || total === null) {
    return [];
  }
  if (BigInt(net) + BigInt(vat) === BigInt(total)) {
    return [];
  }
  return [
    {
      code: "net_vat_total_mismatch",
      netAmountMinor: net,
      vatAmountMinor: vat,
      totalAmountMinor: total,
    },
  ];
}

export function suggestParty(
  fields: ExtractedDocumentFields,
  parties: readonly PartyTaxId[],
): { readonly suggestedPartyId: string | null; readonly conflicts: ExtractionConflict[] } {
  const wanted = new Set(
    [fields.issuerCuit, fields.recipientCuit]
      .map((value) => normalizeCuit(value))
      .filter((value): value is string => value !== null),
  );
  const matches = parties.filter((party) => {
    const taxId = normalizeCuit(party.taxId);
    return taxId !== null && wanted.has(taxId);
  });
  const ids = [...new Set(matches.map((party) => party.partyId))];
  if (ids.length === 1) {
    return { suggestedPartyId: ids[0] ?? null, conflicts: [] };
  }
  if (ids.length > 1) {
    return { suggestedPartyId: null, conflicts: [{ code: "ambiguous_party" }] };
  }
  return { suggestedPartyId: null, conflicts: [] };
}

function minorOrNull(value: string | null): string | null {
  return value !== null && /^\d+$/.test(value) ? value : null;
}

function hasUsefulText(folded: string): boolean {
  const letters = folded.replace(/[^A-Z]/g, "");
  return letters.length >= 20;
}

function voucherTypeOf(folded: string): string | null {
  const named = folded.match(
    /NOTA DE CREDITO\s+([ABC])|NOTA DE DEBITO\s+([ABC])|FACTURA\s+([ABC])/,
  );
  if (named !== null) {
    if (named[1] !== undefined) {
      return "NC";
    }
    if (named[2] !== undefined) {
      return "ND";
    }
    return named[3] ?? null;
  }
  const code = folded.match(/\bCOD(?:IGO|\.)?\s*:?\s*(\d{1,3})\b/);
  if (code?.[1] === undefined) {
    return null;
  }
  return VOUCHER_CODES[code[1]] ?? null;
}

function labeledDate(folded: string, pattern: RegExp): string | null {
  const match = folded.match(pattern);
  const raw = match?.[1];
  if (raw === undefined) {
    return null;
  }
  const parts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  if (parts === null) {
    return null;
  }
  const day = Number(parts[1]);
  const month = Number(parts[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return `${parts[3]}-${parts[2]}-${parts[1]}`;
}

function labeledMinor(folded: string, pattern: RegExp): string | null {
  const match = folded.match(pattern);
  const raw = match?.[1];
  if (raw === undefined) {
    return null;
  }
  const amount = /^(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})$/.exec(raw);
  if (amount?.[1] === undefined || amount[2] === undefined) {
    return null;
  }
  return (BigInt(amount[1].replaceAll(".", "")) * 100n + BigInt(amount[2])).toString();
}

function labeledNames(text: string): string[] {
  return [...text.matchAll(/Raz[oó]n Social:?\s*([^\n\r]{2,80})/gi)]
    .map((match) => match[1]?.trim() ?? "")
    .filter((name) => name !== "");
}

function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[ \t]+/g, " ");
}

function textFromContent(content: string): string {
  const pieces: string[] = [];
  const literals = /\((?:\\.|[^\\)])*\)\s*(Tj|'|")?/g;
  for (const match of content.matchAll(literals)) {
    const literal = match[0];
    const close = literal.lastIndexOf(")");
    if (close <= 0) {
      continue;
    }
    const decoded = decodePdfLiteral(literal.slice(1, close));
    if (decoded.trim() !== "") {
      pieces.push(decoded);
    }
  }
  return pieces.join(" ");
}

function decodePdfLiteral(value: string): string {
  let out = "";
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char !== "\\") {
      out += char ?? "";
      continue;
    }
    const next = value[index + 1];
    if (next === "n") {
      out += "\n";
      index += 1;
    } else if (next === "r") {
      out += "\r";
      index += 1;
    } else if (next === "t") {
      out += "\t";
      index += 1;
    } else if (next === "(" || next === ")" || next === "\\") {
      out += next;
      index += 1;
    } else if (next !== undefined && /[0-7]/.test(next)) {
      const octal = /^[0-7]{1,3}/.exec(value.slice(index + 1));
      if (octal !== null) {
        out += String.fromCharCode(Number.parseInt(octal[0], 8));
        index += octal[0].length;
      }
    }
  }
  return out;
}
