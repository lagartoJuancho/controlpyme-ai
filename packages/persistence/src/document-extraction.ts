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
  /** Vision only: a bank transfer screenshot or a check photo. Null for invoices. */
  readonly paymentKind?: "bank_transfer" | "check" | null;
  /** Vision only: incoming (a collection) or outgoing (a payment) for a transfer. */
  readonly transferDirection?: "incoming" | "outgoing" | null;
  readonly senderName?: string | null;
  readonly cbuOrAlias?: string | null;
  readonly operationNumber?: string | null;
  readonly bankName?: string | null;
  readonly checkNumber?: string | null;
  readonly checkDueDate?: string | null;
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
  readonly customer?: boolean;
  readonly supplier?: boolean;
};

export type CompanyTaxIdentity = {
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

/**
 * Embedded text of a digital PDF, in page order and, within each page, top to
 * bottom then left to right. A stream without text positions stays in operator
 * order. A scan with no text operators returns "".
 */
export function extractPdfText(bytes: Uint8Array): string {
  const source = Buffer.from(bytes).toString("latin1");
  const pages = new Map<number, { fragments: TextFragment[]; loose: string[] }>();
  const order: number[] = [];
  const bucket = (page: number): { fragments: TextFragment[]; loose: string[] } => {
    const found = pages.get(page);
    if (found !== undefined) {
      return found;
    }
    const created = { fragments: [], loose: [] };
    pages.set(page, created);
    order.push(page);
    return created;
  };
  for (const stream of contentStreamsInOrder(source)) {
    const read = readContentStream(stream.decoded, stream.page);
    const page = bucket(stream.page);
    if (read.positioned && read.fragments.length > 0) {
      page.fragments.push(...read.fragments);
    } else if (read.fallback.trim() !== "") {
      page.loose.push(read.fallback.trim());
    }
  }
  return order
    .map((page) => {
      const entry = pages.get(page);
      if (entry === undefined) {
        return "";
      }
      const laid = entry.fragments.length > 0 ? layoutFragments(entry.fragments) : "";
      return [laid, ...entry.loose].filter((part) => part !== "").join("\n");
    })
    .filter((part) => part !== "")
    .join("\n");
}

export function parseAfipInvoiceText(text: string): ExtractedDocumentFields | null {
  const folded = fold(text);
  if (!hasUsefulText(folded) || !looksLikeAfipInvoice(folded)) {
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
  const pairedNumbers = folded.match(
    /PUNTO DE VENTA:?\s*COMP\.?\s*NRO\.?:?\s*(\d{4,5})\s+(\d{1,8})/,
  );
  const salePoint = folded.match(/PUNTO DE VENTA:?\s*(\d{1,5})/);
  const number = folded.match(/COMP\.?\s*NRO\.?:?\s*(\d{1,8})/);
  const combined = folded.match(/\b(\d{4,5})\s*-\s*(\d{8})\b/);
  const names = labeledNames(text);
  const cae = folded.match(/CAE(?:\s*N[°º.]?)?:?\s*(\d{14})/);
  return {
    ...emptyExtractedFields(),
    voucherType,
    pointOfSale: pairedNumbers?.[1] ?? salePoint?.[1] ?? combined?.[1] ?? null,
    voucherNumber: pairedNumbers?.[2] ?? number?.[1] ?? combined?.[2] ?? null,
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
    caeDueDate: labeledDate(
      folded,
      /(?:FECHA\s+DE\s+)?VTO\.?\s*(?:DE\s+)?CAE:?\s*(\d{2}\/\d{2}\/\d{4})/,
    ),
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

/**
 * The company CUIT decides the direction when it matches exactly one side.
 * A missing or ambiguous CUIT keeps the direction already on the fields.
 */
export function inferDirectionFromCompany(
  fields: ExtractedDocumentFields,
  company: CompanyTaxIdentity | null,
): "issued" | "received" | null {
  const companyCuit = normalizeCuit(company?.taxId);
  if (companyCuit === null) {
    return fields.direction;
  }
  const issuerIsCompany = normalizeCuit(fields.issuerCuit) === companyCuit;
  const recipientIsCompany = normalizeCuit(fields.recipientCuit) === companyCuit;
  if (issuerIsCompany && !recipientIsCompany) {
    return "issued";
  }
  if (recipientIsCompany && !issuerIsCompany) {
    return "received";
  }
  return fields.direction;
}

export function suggestParty(
  fields: ExtractedDocumentFields,
  parties: readonly PartyTaxId[],
  company?: CompanyTaxIdentity | null,
): { readonly suggestedPartyId: string | null; readonly conflicts: ExtractionConflict[] } {
  const companyCuit = normalizeCuit(company?.taxId);
  const focus =
    fields.direction === "issued"
      ? fields.recipientCuit
      : fields.direction === "received"
        ? fields.issuerCuit
        : null;
  const wanted = new Set(
    (focus === null ? [fields.issuerCuit, fields.recipientCuit] : [focus])
      .map((value) => normalizeCuit(value))
      .filter((value): value is string => value !== null && value !== companyCuit),
  );
  let matches = parties.filter((party) => {
    const taxId = normalizeCuit(party.taxId);
    return taxId !== null && wanted.has(taxId);
  });
  if (fields.direction === "issued") {
    const customers = matches.filter((party) => party.customer === true);
    if (customers.length > 0) {
      matches = customers;
    }
  }
  if (fields.direction === "received") {
    const suppliers = matches.filter((party) => party.supplier === true);
    if (suppliers.length > 0) {
      matches = suppliers;
    }
  }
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

function looksLikeAfipInvoice(folded: string): boolean {
  const titled = /FACTURA|NOTA DE CREDITO|NOTA DE DEBITO|COMPROBANTE AUTORIZADO/.test(folded);
  const proven = /CAE|PUNTO DE VENTA|COMP\.?\s*NRO|COMPROBANTE AUTORIZADO/.test(folded);
  return titled && proven;
}

function voucherTypeOf(folded: string): string | null {
  const named = folded.match(
    /NOTA DE CREDITO(?:[ \t]+|\s*\n\s*)([ABC])\b|NOTA DE DEBITO(?:[ \t]+|\s*\n\s*)([ABC])\b|FACTURA(?:[ \t]+|\s*\n\s*)([ABC])\b/,
  );
  if (named !== null) {
    if (named[1] !== undefined) {
      return "NC";
    }
    if (named[2] !== undefined) {
      return "ND";
    }
    if (named[3] !== undefined) {
      return named[3];
    }
  }
  const code = folded.match(/\bCOD(?:IGO)?\.?\s*:?\s*(\d{2,3})\b/);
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
  return [...text.matchAll(/(?:Apellido y Nombre\s*\/\s*)?Raz[oó]n Social:?\s*([^\n\r]+)/gi)]
    .map((match) => trimNeighborLabels(match[1] ?? ""))
    .filter((name) => name.length >= 2);
}

function trimNeighborLabels(value: string): string {
  const cut = value.split(
    /\s+(?=Fecha de Emisi[oó]n\s*:|CUIT\s*:|Condici[oó]n frente al IVA\s*:|Domicilio Comercial\s*:)/i,
  )[0];
  return (cut ?? "").trim();
}

function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[ \t]+/g, " ");
}

const LINE_TOLERANCE_PT = 3;
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

type Matrix = readonly [number, number, number, number, number, number];

type TextFragment = {
  page: number;
  x: number;
  y: number;
  text: string;
  index: number;
};

type ContentStream = { page: number; decoded: string };

type PdfOperand =
  | { kind: "num"; value: number }
  | { kind: "str"; value: string }
  | { kind: "name"; value: string }
  | { kind: "arr"; value: PdfOperand[] };

type PdfToken = PdfOperand | { kind: "op"; value: string };

function contentStreamsInOrder(source: string): ContentStream[] {
  const objects = readPdfObjects(source);
  const byId = new Map(objects.map((object) => [object.id, object]));
  const contents = pageContentIds(byId);
  const chosen =
    contents.length > 0
      ? contents
      : objects
          .filter((object) => object.stream !== null)
          .map((object) => ({ page: object.id, id: object.id }));
  const streams: ContentStream[] = [];
  chosen.forEach((entry, index) => {
    const object = byId.get(entry.id);
    if (object?.stream === null || object?.stream === undefined) {
      return;
    }
    const decoded = decodeStream(object.head, object.stream);
    if (decoded !== null) {
      streams.push({ page: contents.length > 0 ? entry.page : index + 1, decoded });
    }
  });
  return streams;
}

function pageContentIds(byId: Map<number, PdfObject>): Array<{ page: number; id: number }> {
  const pages = [...byId.values()].find((object) => /\/Type\s*\/Pages\b/.test(object.head));
  if (pages === undefined) {
    return [];
  }
  const pageIds = kidsOf(pages.head, byId);
  const contents: Array<{ page: number; id: number }> = [];
  pageIds.forEach((pageId, index) => {
    const page = byId.get(pageId);
    if (page === undefined || !/\/Type\s*\/Page\b/.test(page.head)) {
      return;
    }
    for (const contentId of contentRefs(page.head)) {
      contents.push({ page: index + 1, id: contentId });
    }
  });
  return contents;
}

function kidsOf(head: string, byId: Map<number, PdfObject>, seen = new Set<number>()): number[] {
  const kids = /\/Kids\s*\[([^\]]*)\]/.exec(head)?.[1] ?? "";
  const ids: number[] = [];
  for (const match of kids.matchAll(/(\d+)\s+0\s+R/g)) {
    const id = Number(match[1]);
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    const child = byId.get(id);
    if (child !== undefined && /\/Type\s*\/Pages\b/.test(child.head)) {
      ids.push(...kidsOf(child.head, byId, seen));
    } else {
      ids.push(id);
    }
  }
  return ids;
}

function contentRefs(head: string): number[] {
  const array = /\/Contents\s*\[([^\]]*)\]/.exec(head);
  if (array?.[1] !== undefined) {
    return [...array[1].matchAll(/(\d+)\s+0\s+R/g)].map((match) => Number(match[1]));
  }
  const single = /\/Contents\s+(\d+)\s+0\s+R/.exec(head);
  return single?.[1] === undefined ? [] : [Number(single[1])];
}

type PdfObject = { id: number; head: string; stream: Uint8Array | null };

function readPdfObjects(source: string): PdfObject[] {
  const objects: PdfObject[] = [];
  const marker = /(\d+)\s+0\s+obj/g;
  let match: RegExpExecArray | null;
  while ((match = marker.exec(source)) !== null) {
    const id = Number(match[1]);
    const from = match.index + match[0].length;
    const endobj = source.indexOf("endobj", from);
    if (endobj < 0) {
      break;
    }
    const streamAt = findStreamToken(source, from, endobj);
    if (streamAt < 0) {
      objects.push({ id, head: source.slice(from, endobj), stream: null });
      marker.lastIndex = endobj + "endobj".length;
      continue;
    }
    const head = source.slice(from, streamAt);
    let dataStart = streamAt + "stream".length;
    if (source[dataStart] === "\r") {
      dataStart += 1;
    }
    if (source[dataStart] === "\n") {
      dataStart += 1;
    }
    const length = /\/Length\s+(\d+)/.exec(head)?.[1];
    const raw =
      length === undefined
        ? source.slice(dataStart, source.indexOf("endstream", dataStart)).replace(/\r?\n$/, "")
        : source.slice(dataStart, dataStart + Number(length));
    objects.push({ id, head, stream: Buffer.from(raw, "latin1") });
    const endstream = source.indexOf("endstream", dataStart + raw.length);
    const nextEnd = source.indexOf("endobj", endstream < 0 ? dataStart : endstream);
    marker.lastIndex = nextEnd < 0 ? source.length : nextEnd + "endobj".length;
  }
  return objects;
}

function findStreamToken(source: string, from: number, until: number): number {
  let cursor = from;
  while (cursor < until) {
    const at = source.indexOf("stream", cursor);
    if (at < 0 || at >= until) {
      return -1;
    }
    const prev = source[at - 1] ?? " ";
    const next = source[at + 6] ?? "";
    if (
      (prev === " " || prev === "\n" || prev === "\r" || prev === ">") &&
      (next === "\n" || next === "\r")
    ) {
      return at;
    }
    cursor = at + 6;
  }
  return -1;
}

function decodeStream(head: string, stream: Uint8Array): string | null {
  if (!/\/FlateDecode/.test(head)) {
    return Buffer.from(stream).toString("latin1");
  }
  try {
    return inflateSync(stream).toString("latin1");
  } catch {
    return null;
  }
}

function readContentStream(
  content: string,
  page: number,
): { positioned: boolean; fragments: TextFragment[]; fallback: string } {
  const tokens = tokenizeContent(content);
  let ctm: Matrix = IDENTITY;
  const graphics: Matrix[] = [];
  let textMatrix: Matrix = IDENTITY;
  let lineMatrix: Matrix = IDENTITY;
  let leading = 0;
  let fontSize = 10;
  let positioned = false;
  let index = 0;
  const operands: PdfOperand[] = [];
  const fragments: TextFragment[] = [];

  const place = (): { x: number; y: number } => {
    const placed = multiply(ctm, textMatrix);
    return { x: placed[4], y: placed[5] };
  };
  const show = (text: string): void => {
    if (text.trim() === "") {
      return;
    }
    const at = place();
    fragments.push({ page, x: at.x, y: at.y, text, index });
    index += 1;
    textMatrix = multiply(textMatrix, translate(text.length * fontSize * 0.5, 0));
  };
  const moveBy = (tx: number, ty: number): void => {
    lineMatrix = multiply(lineMatrix, translate(tx, ty));
    textMatrix = lineMatrix;
    positioned = true;
  };

  for (const token of tokens) {
    if (token.kind !== "op") {
      operands.push(token);
      continue;
    }
    const numbers = lastNumbers(operands);
    switch (token.value) {
      case "q":
        graphics.push(ctm);
        break;
      case "Q":
        ctm = graphics.pop() ?? ctm;
        break;
      case "cm": {
        const matrix = matrixFrom(numbers);
        if (matrix !== null) {
          ctm = multiply(ctm, matrix);
        }
        break;
      }
      case "BT":
        textMatrix = IDENTITY;
        lineMatrix = IDENTITY;
        break;
      case "Tm": {
        const matrix = matrixFrom(numbers);
        if (matrix !== null) {
          textMatrix = matrix;
          lineMatrix = textMatrix;
          positioned = true;
        }
        break;
      }
      case "Td":
        if (numbers.length >= 2) {
          moveBy(numbers[numbers.length - 2] ?? 0, numbers[numbers.length - 1] ?? 0);
        }
        break;
      case "TD":
        if (numbers.length >= 2) {
          const ty = numbers[numbers.length - 1] ?? 0;
          leading = -ty;
          moveBy(numbers[numbers.length - 2] ?? 0, ty);
        }
        break;
      case "T*":
        moveBy(0, -leading);
        break;
      case "TL":
        if (numbers.length >= 1) {
          leading = numbers[numbers.length - 1] ?? leading;
        }
        break;
      case "Tf":
        if (numbers.length >= 1 && (numbers[numbers.length - 1] ?? 0) > 0) {
          fontSize = numbers[numbers.length - 1] ?? fontSize;
        }
        break;
      case "Tj":
        show(lastString(operands));
        break;
      case "TJ":
        show(arrayText(operands));
        break;
      case "'":
        moveBy(0, -leading);
        show(lastString(operands));
        break;
      case '"':
        moveBy(0, -leading);
        show(lastString(operands));
        break;
      default:
        break;
    }
    operands.length = 0;
  }
  return { positioned, fragments, fallback: textFromContent(content) };
}

function layoutFragments(fragments: TextFragment[]): string {
  const sorted = [...fragments].sort(
    (left, right) =>
      left.page - right.page || right.y - left.y || left.x - right.x || left.index - right.index,
  );
  const lines: Array<{ page: number; y: number; parts: string[] }> = [];
  for (const fragment of sorted) {
    const line = lines[lines.length - 1];
    if (
      line !== undefined &&
      line.page === fragment.page &&
      Math.abs(line.y - fragment.y) <= LINE_TOLERANCE_PT
    ) {
      line.parts.push(fragment.text);
      continue;
    }
    lines.push({ page: fragment.page, y: fragment.y, parts: [fragment.text] });
  }
  return lines.map((line) => line.parts.join(" ")).join("\n");
}

function multiply(left: Matrix, right: Matrix): Matrix {
  const [a1, b1, c1, d1, e1, f1] = left;
  const [a2, b2, c2, d2, e2, f2] = right;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

function translate(tx: number, ty: number): Matrix {
  return [1, 0, 0, 1, tx, ty];
}

function matrixFrom(values: number[]): Matrix | null {
  const slice = values.slice(-6);
  const [a, b, c, d, e, f] = slice;
  if (
    slice.length < 6 ||
    a === undefined ||
    b === undefined ||
    c === undefined ||
    d === undefined ||
    e === undefined ||
    f === undefined
  ) {
    return null;
  }
  return [a, b, c, d, e, f];
}

function lastNumbers(operands: PdfOperand[]): number[] {
  const numbers: number[] = [];
  for (let index = operands.length - 1; index >= 0; index -= 1) {
    const operand = operands[index];
    if (operand?.kind !== "num") {
      break;
    }
    numbers.push(operand.value);
  }
  return numbers.reverse();
}

function lastString(operands: PdfOperand[]): string {
  for (let index = operands.length - 1; index >= 0; index -= 1) {
    const operand = operands[index];
    if (operand?.kind === "str") {
      return operand.value;
    }
  }
  return "";
}

function arrayText(operands: PdfOperand[]): string {
  const array = [...operands].reverse().find((operand) => operand.kind === "arr");
  if (array === undefined || array.kind !== "arr") {
    return lastString(operands);
  }
  return array.value.map((item) => (item.kind === "str" ? item.value : "")).join("");
}

function tokenizeContent(content: string): PdfToken[] {
  const parsed = parseTokens(content, 0, false);
  return parsed.tokens;
}

function parseTokens(
  content: string,
  start: number,
  insideArray: boolean,
): { tokens: PdfToken[]; next: number } {
  const tokens: PdfToken[] = [];
  let index = start;
  while (index < content.length) {
    const char = content[index] ?? "";
    if (char === " " || char === "\t" || char === "\r" || char === "\n" || char === "\f") {
      index += 1;
      continue;
    }
    if (char === "%") {
      while (index < content.length && content[index] !== "\n" && content[index] !== "\r") {
        index += 1;
      }
      continue;
    }
    if (insideArray && char === "]") {
      return { tokens, next: index + 1 };
    }
    if (char === "(") {
      const literal = readLiteral(content, index);
      tokens.push({ kind: "str", value: literal.value });
      index = literal.next;
      continue;
    }
    if (char === "<" && content[index + 1] !== "<") {
      const end = content.indexOf(">", index + 1);
      tokens.push({
        kind: "str",
        value: end < 0 ? "" : decodeHex(content.slice(index + 1, end)),
      });
      index = end < 0 ? content.length : end + 1;
      continue;
    }
    if (char === "[") {
      const nested = parseTokens(content, index + 1, true);
      tokens.push({
        kind: "arr",
        value: nested.tokens.filter((token): token is PdfOperand => token.kind !== "op"),
      });
      index = nested.next;
      continue;
    }
    if (char === "/") {
      const nameStart = index + 1;
      index += 1;
      while (index < content.length && !isDelimiter(content[index] ?? "")) {
        index += 1;
      }
      tokens.push({ kind: "name", value: content.slice(nameStart, index) });
      continue;
    }
    const number = /^[+-]?(?:\d+\.\d*|\.\d+|\d+)/.exec(content.slice(index));
    if (number !== null && isNumberStart(content, index)) {
      tokens.push({ kind: "num", value: Number(number[0]) });
      index += number[0].length;
      continue;
    }
    if (char === "'" || char === '"') {
      tokens.push({ kind: "op", value: char });
      index += 1;
      continue;
    }
    const operator = /^[A-Za-z*][A-Za-z0-9*]*/.exec(content.slice(index));
    if (operator !== null) {
      tokens.push({ kind: "op", value: operator[0] });
      index += operator[0].length;
      continue;
    }
    index += 1;
  }
  return { tokens, next: index };
}

function isNumberStart(content: string, index: number): boolean {
  const char = content[index] ?? "";
  if (char >= "0" && char <= "9") {
    return true;
  }
  if (char === ".") {
    const next = content[index + 1] ?? "";
    return next >= "0" && next <= "9";
  }
  if (char === "+" || char === "-") {
    const next = content[index + 1] ?? "";
    return next === "." || (next >= "0" && next <= "9");
  }
  return false;
}

function isDelimiter(char: string): boolean {
  return (
    char === " " ||
    char === "\t" ||
    char === "\r" ||
    char === "\n" ||
    char === "\f" ||
    char === "(" ||
    char === ")" ||
    char === "<" ||
    char === ">" ||
    char === "[" ||
    char === "]" ||
    char === "{" ||
    char === "}" ||
    char === "/" ||
    char === "%"
  );
}

function readLiteral(content: string, start: number): { value: string; next: number } {
  let index = start + 1;
  let raw = "";
  let depth = 1;
  while (index < content.length && depth > 0) {
    const char = content[index] ?? "";
    if (char === "\\") {
      raw += char + (content[index + 1] ?? "");
      index += 2;
      continue;
    }
    if (char === "(") {
      depth += 1;
      raw += char;
      index += 1;
      continue;
    }
    if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        index += 1;
        break;
      }
      raw += char;
      index += 1;
      continue;
    }
    raw += char;
    index += 1;
  }
  return { value: decodePdfLiteral(raw), next: index };
}

function decodeHex(value: string): string {
  const hex = value.replace(/\s+/g, "");
  const padded = hex.length % 2 === 0 ? hex : `${hex}0`;
  let out = "";
  for (let index = 0; index < padded.length; index += 2) {
    const byte = Number.parseInt(padded.slice(index, index + 2), 16);
    if (!Number.isNaN(byte)) {
      out += String.fromCharCode(byte);
    }
  }
  return out;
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
