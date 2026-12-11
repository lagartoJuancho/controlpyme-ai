import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  arithmeticConflicts,
  emptyExtractedFields,
  extractPdfText,
  parseAfipInvoiceText,
  suggestParty,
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
