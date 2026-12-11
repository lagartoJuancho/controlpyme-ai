import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  arithmeticConflicts,
  emptyExtractedFields,
  extractPdfText,
  inferDirectionFromCompany,
  parseAfipInvoiceText,
  suggestParty,
  type ExtractedDocumentFields,
} from "./document-extraction.js";

const migration = readFileSync(
  new URL("../migrations/0023_document_extraction.sql", import.meta.url),
  "utf8",
);

describe("document extraction migration", () => {
  it("forces RLS and keeps portfolio checks out of the processing constraint", () => {
    expect(migration).toContain(
      'ALTER TABLE "documents"."document_extraction" FORCE ROW LEVEL SECURITY;',
    );
    expect(migration).toContain("documents.claim_received_document()");
    expect(migration).toContain("FOR UPDATE SKIP LOCKED");
    expect(migration).toContain("'afip_pdf_local', 'openai_compatible'");
    expect(migration).toContain("'received', 'processing', 'processed', 'failed'");
    expect(migration).toContain('DROP CONSTRAINT "document_processing_received"');
    expect(migration.toLowerCase()).not.toContain("bytea");
  });
});

describe("AFIP PDF parser", () => {
  it("reads factura A, B and C from embedded text and ignores a scan", () => {
    const facturaA = parseAfipInvoiceText(
      extractPdfText(digitalPdf(afipLines("A", "1.000,00", "210,00", "1.210,00"))),
    );
    expect(facturaA).toMatchObject({
      voucherType: "A",
      pointOfSale: "00003",
      voucherNumber: "00001234",
      issueDate: "2026-12-11",
      issuerCuit: "30-71234567-8",
      recipientCuit: "20-12345678-6",
      currency: "ARS",
      netAmountMinor: "100000",
      vatAmountMinor: "21000",
      totalAmountMinor: "121000",
      cae: "12345678901234",
      caeDueDate: "2026-12-21",
    });
    expect(
      parseAfipInvoiceText(extractPdfText(digitalPdf(afipLines("B", "500,00", "0,00", "500,00"))))
        ?.voucherType,
    ).toBe("B");
    expect(
      parseAfipInvoiceText(extractPdfText(digitalPdf(afipLines("C", "800,00", "0,00", "800,00"))))
        ?.voucherType,
    ).toBe("C");
    expect(extractPdfText(new Uint8Array(Buffer.from("%PDF-1.4\n%%EOF")))).toBe("");
    expect(parseAfipInvoiceText("imagen escaneada sin datos")).toBeNull();
    const compressed = parseAfipInvoiceText(
      extractPdfText(flatePdf(afipLines("A", "1.000,00", "210,00", "1.210,00"))),
    );
    expect(compressed?.voucherType).toBe("A");
    expect(compressed?.totalAmountMinor).toBe("121000");
  });

  it("keeps a stream without positions in operator order", () => {
    expect(extractPdfText(rawPdf("BT (Hola) Tj (Mundo) Tj ET"))).toBe("Hola Mundo");
    expect(
      extractPdfText(rawPdf("BT /F1 10 Tf 40 700 Td (Etiqueta) Tj 80 0 Td (Valor) Tj ET")),
    ).toBe("Etiqueta Valor");
  });

  it("reads a PDFium-style AFIP invoice whose labels are emitted before the values", () => {
    const bytes = positionalAfipPdf();
    const text = extractPdfText(bytes);
    expect(text).not.toMatch(/AFIP|ARCA/);
    expect(text.indexOf("ORIGINAL")).toBeLessThan(text.indexOf("DUPLICADO"));
    expect(text.indexOf("DUPLICADO")).toBeLessThan(text.indexOf("TRIPLICADO"));
    expect(text).toContain("FACTURA A COD. 01");
    expect(text).toContain("Punto de Venta: 00001 Comp. Nro: 00000817");
    expect(text).toContain("CAE N°: 71234567890123");
    expect(text).toContain("Importe Neto Gravado: $ 1590000,00");
    const fields = parseAfipInvoiceText(text);
    expect(fields).toMatchObject({
      voucherType: "A",
      pointOfSale: "00001",
      voucherNumber: "00000817",
      issueDate: "2026-12-11",
      issuerCuit: "30-71234567-8",
      issuerName: "TALLER NORTE SA",
      recipientCuit: "20-30111222-3",
      recipientName: "CLIENTE DEMO SRL",
      netAmountMinor: "159000000",
      vatAmountMinor: "33390000",
      totalAmountMinor: "192390000",
      cae: "71234567890123",
      caeDueDate: "2026-12-21",
    });
    expect(arithmeticConflicts(fields ?? emptyExtractedFields())).toEqual([]);
  });

  it("accepts COD and a CAE label when the letter is not glued to FACTURA", () => {
    const fields = parseAfipInvoiceText(
      [
        "FACTURA",
        "COD. 01",
        "Punto de Venta: 00001",
        "Comp. Nro: 00000817",
        "Fecha de Emisión: 11/12/2026",
        "CUIT: 30-71234567-8",
        "Apellido y Nombre / Razón Social: TALLER NORTE SA Fecha de Emisión: 11/12/2026",
        "CUIT: 20-30111222-3",
        "Razón Social: CLIENTE DEMO SRL Condición frente al IVA: Responsable Inscripto",
        "Importe Neto Gravado: $1590000,00",
        "IVA 21%: $ 333900,00",
        "Importe Total: $ 1923900,00",
        "CAE N°: 71234567890123",
        "Fecha de Vto de CAE: 21/12/2026",
        "Comprobante Autorizado",
      ].join("\n"),
    );
    expect(fields).toMatchObject({
      voucherType: "A",
      issuerName: "TALLER NORTE SA",
      recipientName: "CLIENTE DEMO SRL",
      cae: "71234567890123",
      caeDueDate: "2026-12-21",
      totalAmountMinor: "192390000",
    });
    expect(parseAfipInvoiceText("FACTURA\nmenu del dia")).toBeNull();
  });

  it("reads both numbers when the labels sit together and the values follow", () => {
    const base = [
      "FACTURA A",
      "Fecha de Emision: 11/12/2026",
      "CUIT: 30-71234567-8",
      "Razon Social: Taller Norte SA",
      "CUIT: 20-30111222-3",
      "Razon Social: Cliente Demo SRL",
      "Importe Total: 1923900,00",
      "CAE: 71234567890123",
    ];
    expect(
      parseAfipInvoiceText(["Punto de Venta: Comp. Nro: 00001 00000817", ...base].join("\n")),
    ).toMatchObject({ pointOfSale: "00001", voucherNumber: "00000817" });
    expect(
      parseAfipInvoiceText(["Punto de Venta: 00001 Comp. Nro: 00000817", ...base].join("\n")),
    ).toMatchObject({ pointOfSale: "00001", voucherNumber: "00000817" });
  });
});

describe("deterministic extraction checks", () => {
  it("records a net plus VAT mismatch and does not change the amounts", () => {
    const fields = {
      ...emptyExtractedFields(),
      netAmountMinor: "100000",
      vatAmountMinor: "21000",
      totalAmountMinor: "130000",
    };
    expect(arithmeticConflicts(fields)).toEqual([
      {
        code: "net_vat_total_mismatch",
        netAmountMinor: "100000",
        vatAmountMinor: "21000",
        totalAmountMinor: "130000",
      },
    ]);
    expect(fields.totalAmountMinor).toBe("130000");
    expect(arithmeticConflicts({ ...fields, totalAmountMinor: "121000" })).toEqual([]);
  });

  it("matches one normalized CUIT and refuses to choose between two parties", () => {
    const fields = {
      ...emptyExtractedFields(),
      issuerCuit: "30-71234567-8",
      recipientCuit: "20-12345678-6",
    };
    expect(
      suggestParty(fields, [{ partyId: "party-1", taxId: "30712345678" }]).suggestedPartyId,
    ).toBe("party-1");
    expect(
      suggestParty(fields, [
        { partyId: "party-1", taxId: "30-71234567-8" },
        { partyId: "party-2", taxId: "20123456786" },
      ]),
    ).toEqual({ suggestedPartyId: null, conflicts: [{ code: "ambiguous_party" }] });
    expect(suggestParty(fields, [{ partyId: "party-3", taxId: "27-00000000-4" }])).toEqual({
      suggestedPartyId: null,
      conflicts: [],
    });
  });

  it("treats the company CUIT as the issuer of a sale and suggests the customer", () => {
    const fields: ExtractedDocumentFields = {
      ...emptyExtractedFields(),
      issuerCuit: "30-71234567-8",
      recipientCuit: "20-12345678-6",
      direction: null,
    };
    const company = { taxId: "30712345678" };
    expect(inferDirectionFromCompany(fields, company)).toBe("issued");
    expect(
      suggestParty(
        { ...fields, direction: "issued" },
        [
          { partyId: "company", taxId: "30-71234567-8", customer: true },
          { partyId: "customer", taxId: "20123456786", customer: true },
          { partyId: "other", taxId: "20123456786", supplier: true },
        ],
        company,
      ),
    ).toEqual({ suggestedPartyId: "customer", conflicts: [] });
  });

  it("treats the company CUIT as the recipient of an expense and suggests the supplier", () => {
    const fields: ExtractedDocumentFields = {
      ...emptyExtractedFields(),
      issuerCuit: "27-00000000-4",
      recipientCuit: "30-71234567-8",
      direction: "issued",
    };
    const company = { taxId: "30-71234567-8" };
    expect(inferDirectionFromCompany(fields, company)).toBe("received");
    expect(
      suggestParty(
        { ...fields, direction: "received" },
        [
          { partyId: "company", taxId: "30712345678", supplier: true },
          { partyId: "supplier", taxId: "27000000004", supplier: true },
          { partyId: "customer-same", taxId: "27-00000000-4", customer: true },
        ],
        company,
      ),
    ).toEqual({ suggestedPartyId: "supplier", conflicts: [] });
  });

  it("keeps the incoming direction when the company CUIT is missing or matches neither side", () => {
    const fields: ExtractedDocumentFields = {
      ...emptyExtractedFields(),
      issuerCuit: "27-00000000-4",
      recipientCuit: "20-12345678-6",
      direction: null,
    };
    expect(inferDirectionFromCompany(fields, null)).toBeNull();
    expect(inferDirectionFromCompany(fields, { taxId: null })).toBeNull();
    expect(inferDirectionFromCompany(fields, { taxId: "30-71234567-8" })).toBeNull();
    expect(
      inferDirectionFromCompany({ ...fields, direction: "issued" }, { taxId: "30-71234567-8" }),
    ).toBe("issued");
    expect(suggestParty(fields, [{ partyId: "party-1", taxId: "27000000004" }])).toEqual({
      suggestedPartyId: "party-1",
      conflicts: [],
    });
  });
});

function afipLines(letter: string, net: string, vat: string, total: string): string[] {
  return [
    "ARCA",
    `FACTURA ${letter}`,
    "Punto de Venta: 00003",
    "Comp. Nro: 00001234",
    "Fecha de Emision: 11/12/2026",
    "CUIT: 30-71234567-8",
    "Razon Social: Proveedor SA",
    "CUIT: 20-12345678-6",
    "Razon Social: Cliente SRL",
    `Importe Neto Gravado: ${net}`,
    `IVA 21%: ${vat}`,
    `Importe Total: ${total}`,
    "CAE: 12345678901234",
    "Fecha de Vto. de CAE: 21/12/2026",
  ];
}

function digitalPdf(lines: string[]): Uint8Array {
  const commands = lines
    .map(
      (line) =>
        `(${line.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)")}) Tj`,
    )
    .join(" T* ");
  const stream = `BT /F1 10 Tf 40 760 Td ${commands} ET`;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 400 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += object;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(Buffer.from(pdf));
}

function flatePdf(lines: string[]): Uint8Array {
  const commands = lines.map((line) => `(${line}) Tj`).join(" T* ");
  const stream = `BT /F1 10 Tf 40 760 Td ${commands} ET`;
  const compressed = deflateSync(Buffer.from(stream));
  const object = `4 0 obj << /Filter /FlateDecode /Length ${compressed.length} >> stream\n${compressed.toString("latin1")}\nendstream endobj\n`;
  return new Uint8Array(Buffer.from(`%PDF-1.4\n${object}%%EOF`, "latin1"));
}

function rawPdf(stream: string): Uint8Array {
  const object = `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj\n`;
  return new Uint8Array(Buffer.from(`%PDF-1.4\n${object}%%EOF`));
}

type Glyph = { x: number; y: number; text: string; value?: boolean };

function positionalAfipPdf(): Uint8Array {
  const streams = (["live", "copy-a", "copy-b"] as const).map((kind, index) => {
    const copy = index === 0 ? "ORIGINAL" : index === 1 ? "DUPLICADO" : "TRIPLICADO";
    return deflateSync(Buffer.from(invoiceStream(invoiceGlyphs(copy, kind)), "latin1"));
  });
  const [first, second, third] = streams;
  if (first === undefined || second === undefined || third === undefined) {
    throw new Error("missing page stream");
  }
  const pdf = [
    "%PDF-1.4\n",
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R 5 0 R 7 0 R] /Count 3 >> endobj\n",
    pageObject(3, 4),
    flateObject(4, first),
    pageObject(5, 6),
    flateObject(6, second),
    pageObject(7, 8),
    flateObject(8, third),
    "9 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    "%%EOF",
  ].join("");
  return new Uint8Array(Buffer.from(pdf, "latin1"));
}

function pageObject(id: number, contents: number): string {
  return `${id} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents ${contents} 0 R /Resources << /Font << /F1 9 0 R >> >> >> endobj\n`;
}

function flateObject(id: number, bytes: Buffer): string {
  return `${id} 0 obj << /Filter /FlateDecode /Length ${bytes.length} >> stream\n${bytes.toString("latin1")}\nendstream endobj\n`;
}

function invoiceStream(glyphs: Glyph[]): string {
  const labels = glyphs.filter((glyph) => glyph.value !== true);
  const values = glyphs.filter((glyph) => glyph.value === true);
  const body = [...labels, ...values]
    .map((glyph) => `1 0 0 1 ${glyph.x} ${glyph.y} Tm ${pdfLiteral(glyph.text)} Tj`)
    .join("\n");
  return `q\n1 0 0 1 0 0 cm\nBT\n/F1 10 Tf\n${body}\nET\nQ`;
}

function invoiceGlyphs(copy: string, kind: "live" | "copy-a" | "copy-b"): Glyph[] {
  const live = kind === "live";
  const second = kind === "copy-b";
  const row = (y: number, cells: Array<Omit<Glyph, "y">>): Glyph[] =>
    cells.map((cell) => ({ ...cell, y }));
  return [
    ...row(760, [{ x: 40, text: copy }]),
    ...row(730, [
      { x: 40, text: "FACTURA" },
      { x: 140, text: live ? "A" : "C", value: true },
      { x: 180, text: live ? "COD. 01" : "COD. 11" },
    ]),
    ...row(700, [
      { x: 40, text: "Punto de Venta:" },
      { x: 160, text: live ? "00001" : second ? "00003" : "00002", value: true },
      { x: 230, text: "Comp. Nro:" },
      { x: 320, text: live ? "00000817" : second ? "00000003" : "00000002", value: true },
    ]),
    ...row(670, [
      { x: 40, text: "Fecha de Emisión:" },
      { x: 180, text: live ? "11/12/2026" : second ? "02/02/2020" : "01/01/2020", value: true },
    ]),
    ...row(640, [
      { x: 40, text: "CUIT:" },
      {
        x: 100,
        text: live ? "30-71234567-8" : second ? "20-22222222-3" : "27-00000000-4",
        value: true,
      },
    ]),
    ...row(610, [
      { x: 40, text: "Apellido y Nombre / Razón Social:" },
      {
        x: 280,
        text: live ? "TALLER NORTE SA" : second ? "COPIA DOS SA" : "COPIA UNO SA",
        value: true,
      },
      { x: 430, text: "Condición frente al IVA:" },
      { x: 590, text: "Responsable Inscripto", value: true },
    ]),
    ...row(560, [
      { x: 40, text: "CUIT:" },
      {
        x: 100,
        text: live ? "20-30111222-3" : second ? "30-33333333-4" : "23-11111111-9",
        value: true,
      },
    ]),
    ...row(530, [
      { x: 40, text: "Razón Social:" },
      {
        x: 150,
        text: live ? "CLIENTE DEMO SRL" : second ? "OTRA COPIA SRL" : "COPIA CLIENTE SA",
        value: true,
      },
      { x: 320, text: "Domicilio Comercial:" },
      { x: 470, text: "Calle Falsa 123", value: true },
    ]),
    ...row(480, [
      { x: 40, text: "Importe Neto Gravado:" },
      { x: 220, text: live ? "$ 1590000,00" : second ? "$ 2,00" : "$ 1,00", value: true },
    ]),
    ...row(450, [
      { x: 40, text: "IVA 21%:" },
      { x: 220, text: live ? "$ 333900,00" : "$ 0,00", value: true },
    ]),
    ...row(420, [
      { x: 40, text: "Importe Total:" },
      { x: 220, text: live ? "$ 1923900,00" : second ? "$ 2,00" : "$ 1,00", value: true },
    ]),
    ...row(160, [
      { x: 40, text: "CAE N°:" },
      {
        x: 130,
        text: live ? "71234567890123" : second ? "22222222222222" : "11111111111111",
        value: true,
      },
    ]),
    ...row(130, [
      { x: 40, text: "Fecha de Vto. de CAE:" },
      { x: 200, text: live ? "21/12/2026" : second ? "02/03/2020" : "01/02/2020", value: true },
    ]),
    ...row(100, [{ x: 40, text: "Comprobante Autorizado" }]),
  ];
}

function pdfLiteral(value: string): string {
  return `(${value.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)")})`;
}
