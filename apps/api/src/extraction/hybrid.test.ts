import { describe, expect, it, vi } from "vitest";
import { extractReceipt, type AiExtractionSettings } from "./hybrid.js";

const ai = {
  enabled: true,
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-6-luna",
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
      expect(body.response_format.json_schema.name).toBe("AI_SCHEMA_INVOICE_001");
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
      modelName: "gpt-6-luna",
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
