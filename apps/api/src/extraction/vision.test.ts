import { describe, expect, it, vi } from "vitest";
import { extractReceipt, requestBody, type AiExtractionSettings } from "./hybrid.js";

const ai = {
  enabled: true,
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  timeoutMs: 30000,
} satisfies AiExtractionSettings;

const EMPTY = {
  voucherType: null,
  pointOfSale: null,
  voucherNumber: null,
  issueDate: null,
  issuerName: null,
  issuerCuit: null,
  recipientName: null,
  recipientCuit: null,
  currency: "ARS",
  netAmountMinor: null,
  vatAmountMinor: null,
  totalAmountMinor: null,
  cae: null,
  caeDueDate: null,
  concept: null,
  direction: null,
  transferDirection: null,
  senderName: null,
  cbuOrAlias: null,
  operationNumber: null,
  bankName: null,
  checkNumber: null,
  checkDueDate: null,
};

function completion(body: Record<string, unknown>) {
  return vi.fn(
    async (_url: string, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ ...EMPTY, ...body }) } }],
          usage: { prompt_tokens: 900, completion_tokens: 60 },
        }),
        { status: 200 },
      ),
  );
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

describe("OpenAI vision for Santander transfers and checks", () => {
  it("sends the image as a base64 data URL to OpenAI chat completions with the vision prompt", async () => {
    const fetchImpl = completion({ documentKind: "unknown" });
    await extractReceipt({
      mediaType: "image/jpeg",
      bytes: JPEG,
      ai: { ...ai, apiKey: "test-key", fetchImpl },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    const body = JSON.parse(String(init?.body)) as {
      model: string;
      messages: Array<{
        content: Array<{ type: string; text?: string; image_url?: { url: string } }>;
      }>;
      response_format: { json_schema: { strict: boolean; schema: { required: string[] } } };
    };
    expect(body.model).toBe("gpt-4o-mini");
    const parts = body.messages[0]!.content;
    expect(parts[0]?.text).toContain("Santander");
    expect(parts[0]?.text).toContain("cheque");
    expect(parts[1]?.image_url?.url.startsWith("data:image/jpeg;base64,")).toBe(true);
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.schema.required).toEqual(
      expect.arrayContaining(["transferDirection", "checkNumber", "checkDueDate", "cbuOrAlias"]),
    );
  });

  it("reads an incoming Santander transfer screenshot", async () => {
    const draft = await extractReceipt({
      mediaType: "image/png",
      bytes: new Uint8Array([0x89, 0x50]),
      ai: {
        ...ai,
        apiKey: "test-key",
        fetchImpl: completion({
          documentKind: "bank_transfer",
          issueDate: "2026-12-11",
          totalAmountMinor: "30000000",
          senderName: "CLINICA MODELO SA",
          recipientName: "TRAZZO SRL",
          cbuOrAlias: "trazzo.cobros",
          operationNumber: "123456789",
          bankName: "Santander",
          transferDirection: "incoming",
          direction: "received",
        }),
      },
    });
    expect(draft).toMatchObject({ status: "succeeded", documentKind: "transfer" });
    expect(draft.fields).toMatchObject({
      paymentKind: "bank_transfer",
      transferDirection: "incoming",
      totalAmountMinor: "30000000",
      issueDate: "2026-12-11",
      senderName: "CLINICA MODELO SA",
      recipientName: "TRAZZO SRL",
      cbuOrAlias: "trazzo.cobros",
      operationNumber: "123456789",
      bankName: "Santander",
      direction: null,
    });
  });

  it("reads an outgoing Santander transfer screenshot", async () => {
    const draft = await extractReceipt({
      mediaType: "image/jpeg",
      bytes: JPEG,
      ai: {
        ...ai,
        apiKey: "test-key",
        fetchImpl: completion({
          documentKind: "bank_transfer",
          totalAmountMinor: "8500000",
          recipientName: "EPEC",
          transferDirection: "outgoing",
          bankName: "Santander",
        }),
      },
    });
    expect(draft.fields).toMatchObject({
      paymentKind: "bank_transfer",
      transferDirection: "outgoing",
      recipientName: "EPEC",
      totalAmountMinor: "8500000",
    });
  });

  it("reads a check photo: number, bank, dates, amount and drawer", async () => {
    const draft = await extractReceipt({
      mediaType: "image/jpeg",
      bytes: JPEG,
      ai: {
        ...ai,
        apiKey: "test-key",
        fetchImpl: completion({
          documentKind: "check",
          totalAmountMinor: "18000000",
          bankName: "Banco de la Nación Argentina",
          checkNumber: "N° 00012345",
          issueDate: "2026-12-01",
          checkDueDate: "2027-01-15",
          issuerName: "CAFE CENTRAL SRL",
          transferDirection: "incoming",
        }),
      },
    });
    expect(draft.documentKind).toBe("receipt");
    expect(draft.fields).toMatchObject({
      paymentKind: "check",
      totalAmountMinor: "18000000",
      bankName: "Banco de la Nación Argentina",
      checkNumber: "00012345",
      issueDate: "2026-12-01",
      checkDueDate: "2027-01-15",
      issuerName: "CAFE CENTRAL SRL",
      transferDirection: null,
    });
  });

  it("rejects a malformed vision answer instead of guessing", async () => {
    const draft = await extractReceipt({
      mediaType: "image/jpeg",
      bytes: JPEG,
      ai: {
        ...ai,
        apiKey: "test-key",
        fetchImpl: completion({ documentKind: "check", checkDueDate: "15/01/2027" }),
      },
    });
    expect(draft).toMatchObject({ status: "failed", errorCode: "schema_rejected" });
  });

  it("an invoice photo keeps the invoice schema and no vision keys", async () => {
    const draft = await extractReceipt({
      mediaType: "image/jpeg",
      bytes: JPEG,
      ai: {
        ...ai,
        apiKey: "test-key",
        fetchImpl: completion({
          documentKind: "invoice",
          voucherType: "A",
          totalAmountMinor: "121000",
          bankName: "ignored",
        }),
      },
    });
    expect(draft.documentKind).toBe("invoice");
    expect(draft.fields.voucherType).toBe("A");
    expect(draft.fields.paymentKind).toBeUndefined();
    expect(draft.fields.bankName).toBeUndefined();
  });

  it("an AFIP PDF never reaches OpenAI even with a key", async () => {
    const fetchImpl = vi.fn();
    const draft = await extractReceipt({
      mediaType: "application/pdf",
      bytes: afipPdf(),
      ai: { ...ai, apiKey: "test-key", fetchImpl },
    });
    expect(draft.extractorKind).toBe("afip_pdf_local");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("without an API key an image is skipped and nothing is sent", async () => {
    const fetchImpl = vi.fn();
    const draft = await extractReceipt({
      mediaType: "image/jpeg",
      bytes: JPEG,
      ai: { ...ai, apiKey: "  ", fetchImpl },
    });
    expect(draft).toMatchObject({ status: "skipped", errorCode: "no_ai_provider_configured" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("a non-AFIP PDF uses the text prompt and no image part", () => {
    const body = requestBody({
      mediaType: "application/pdf",
      bytes: new Uint8Array(Buffer.from("%PDF-1.4\n%%EOF")),
      ai: { ...ai, apiKey: "test-key" },
    });
    expect(body.messages[0]?.content).toHaveLength(1);
  });
});

function afipPdf(): Uint8Array {
  const lines = [
    "AFIP",
    "FACTURA C",
    "Punto de Venta: 0001",
    "Comp. Nro: 00000008",
    "Fecha de Emision: 01/12/2026",
    "CUIT: 20-12345678-6",
    "Importe Neto Gravado: 800,00",
    "IVA 21%: 0,00",
    "Importe Total: 800,00",
  ];
  const commands = lines.map((line) => `(${line}) Tj`).join(" T* ");
  const stream = `BT /F1 10 Tf 40 760 Td ${commands} ET`;
  const object = `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj\n`;
  return new Uint8Array(Buffer.from(`%PDF-1.4\n${object}%%EOF`));
}
