import { deflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { arithmeticConflicts } from "@controlpyme/persistence";
import { extractReceipt, type AiExtractionSettings } from "./hybrid.js";

const ai = {
  enabled: true,
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  timeoutMs: 30000,
} satisfies AiExtractionSettings;

describe("hybrid receipt extractor", () => {
  it("keeps a digital AFIP PDF on the local parser and does not call the model", async () => {
    const fetchImpl = vi.fn();
    const draft = await extractReceipt({
      mediaType: "application/pdf",
      bytes: digitalPdf([
        "AFIP",
        "FACTURA C",
        "Punto de Venta: 0001",
        "Comp. Nro: 00000008",
        "Fecha de Emision: 01/12/2026",
        "CUIT: 20-12345678-6",
        "Importe Neto Gravado: 800,00",
        "IVA 21%: 0,00",
        "Importe Total: 800,00",
      ]),
      ai: { ...ai, apiKey: "secret-key", fetchImpl },
    });
    expect(draft.extractorKind).toBe("afip_pdf_local");
    expect(draft.status).toBe("succeeded");
    expect(draft.fields.totalAmountMinor).toBe("80000");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("parses a three-page PDFium AFIP invoice from the original page only", async () => {
    const fetchImpl = vi.fn();
    const draft = await extractReceipt({
      mediaType: "application/pdf",
      bytes: positionalAfipPdf(),
      ai: { ...ai, apiKey: "secret-key", fetchImpl },
    });
    expect(draft.extractorKind).toBe("afip_pdf_local");
    expect(draft.status).toBe("succeeded");
    expect(draft.fields).toMatchObject({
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
    expect(arithmeticConflicts(draft.fields)).toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("skips the model when no API key is configured", async () => {
    const fetchImpl = vi.fn();
    const draft = await extractReceipt({
      mediaType: "image/jpeg",
      bytes: new Uint8Array([1, 2, 3]),
      ai: { ...ai, fetchImpl },
    });
    expect(draft).toMatchObject({
      status: "skipped",
      errorCode: "no_ai_provider_configured",
      documentKind: "unknown",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends a closed schema and records a timeout without the API key", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        response_format: { json_schema: { name: string } };
      };
      expect(body.response_format.json_schema.name).toBe("AI_SCHEMA_RECEIPT_002");
      expect(JSON.stringify(init?.headers)).not.toMatch(/sk-live/);
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  documentKind: "transfer",
                  voucherType: null,
                  pointOfSale: null,
                  voucherNumber: null,
                  issueDate: "2026-12-11",
                  issuerName: null,
                  issuerCuit: null,
                  recipientName: "Cliente Norte",
                  recipientCuit: null,
                  currency: "ARS",
                  netAmountMinor: null,
                  vatAmountMinor: null,
                  totalAmountMinor: "150000",
                  cae: null,
                  caeDueDate: null,
                  concept: "Transferencia",
                  direction: "received",
                }),
              },
            },
          ],
          usage: { prompt_tokens: 12, completion_tokens: 8 },
        }),
        { status: 200 },
      );
    });
    const draft = await extractReceipt({
      mediaType: "image/png",
      bytes: new Uint8Array([1]),
      ai: { ...ai, apiKey: "test-key", fetchImpl },
    });
    expect(draft).toMatchObject({
      extractorKind: "openai_compatible",
      modelName: "gpt-4o-mini",
      status: "succeeded",
      documentKind: "transfer",
      inputTokens: 12,
      outputTokens: 8,
    });
    expect(draft.fields.totalAmountMinor).toBe("150000");

    const hanging = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        }),
    );
    const timedOut = await extractReceipt({
      mediaType: "image/png",
      bytes: new Uint8Array([1]),
      ai: { ...ai, apiKey: "test-key", timeoutMs: 20, fetchImpl: hanging },
    });
    expect(timedOut).toMatchObject({ status: "failed", errorCode: "timeout" });
    expect(JSON.stringify(timedOut)).not.toContain("test-key");
  });
});

function digitalPdf(lines: string[]): Uint8Array {
  const commands = lines.map((line) => `(${line}) Tj`).join(" T* ");
  const stream = `BT /F1 10 Tf 40 760 Td ${commands} ET`;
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
