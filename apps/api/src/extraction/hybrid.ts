/**
 * Hybrid receipt extractor. Level 1 is the local AFIP/ARCA parser ($0, no network).
 * Level 2 is an OpenAI-compatible chat completion (OpenAI by default) with a closed
 * schema. Images get a vision prompt tuned for Banco Santander Argentina transfer
 * screenshots and check photos. A missing API key skips the model and leaves the
 * document to the chat buttons or a person (D-AI-046, D-WA-005).
 */
import {
  emptyExtractedFields,
  extractPdfText,
  EXTRACTION_SCHEMA_VERSION,
  LOCAL_PIPELINE_VERSION,
  parseAfipInvoiceText,
  type ExtractedDocumentFields,
  type ExtractionDocumentKind,
  type ExtractionDraft,
} from "@controlpyme/persistence";

export const AI_PIPELINE_VERSION = "openai-compatible-2";

export type AiExtractionSettings = {
  readonly enabled: boolean;
  readonly apiKey?: string;
  readonly baseUrl: string;
  readonly model: string;
  readonly timeoutMs: number;
  readonly fetchImpl?: typeof fetch;
};

const FIELD_KEYS = [
  "voucherType",
  "pointOfSale",
  "voucherNumber",
  "issueDate",
  "issuerName",
  "issuerCuit",
  "recipientName",
  "recipientCuit",
  "currency",
  "netAmountMinor",
  "vatAmountMinor",
  "totalAmountMinor",
  "cae",
  "caeDueDate",
  "concept",
  "direction",
] as const;

const VISION_KEYS = [
  "transferDirection",
  "senderName",
  "cbuOrAlias",
  "operationNumber",
  "bankName",
  "checkNumber",
  "checkDueDate",
] as const;

const MODEL_KINDS = ["invoice", "receipt", "bank_transfer", "check", "unknown"] as const;
type ModelKind = (typeof MODEL_KINDS)[number];

const TEXT_KEYS = [...FIELD_KEYS, ...VISION_KEYS].filter(
  (key) => key !== "currency" && key !== "direction" && key !== "transferDirection",
);

export const RECEIPT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    documentKind: { type: "string", enum: [...MODEL_KINDS] },
    ...Object.fromEntries(TEXT_KEYS.map((key) => [key, { type: ["string", "null"] }])),
    currency: { type: ["string", "null"], enum: ["ARS", null] },
    direction: { type: ["string", "null"], enum: ["issued", "received", null] },
    transferDirection: { type: ["string", "null"], enum: ["incoming", "outgoing", null] },
  },
  required: ["documentKind", ...FIELD_KEYS, ...VISION_KEYS],
} as const;

/** Instruction for an image: invoices, tickets, Santander transfer screenshots and checks. */
export const VISION_INSTRUCTION = [
  "Sos un extractor de comprobantes de una pyme argentina. Devolvé solo el esquema cerrado.",
  "No inventes importes, fechas, CUIT, nombres ni números. Si un dato no se ve, usá null.",
  "Importes en centavos como texto de dígitos (ej. $300.000,50 -> 30000050). Fechas YYYY-MM-DD.",
  "documentKind:",
  "- bank_transfer: captura o comprobante de transferencia bancaria (muy común: app o home banking de Banco Santander Argentina, 'Transferencia realizada', 'Comprobante de transferencia', 'Recibiste una transferencia'). Completá totalAmountMinor, issueDate (fecha de la operación), senderName (quien envía / titular origen), recipientName (destinatario), cbuOrAlias (CBU, CVU o alias de la contraparte), operationNumber (número de operación, comprobante o transacción), bankName (banco de la app) y transferDirection: incoming si la empresa recibió la plata ('Recibiste', 'Transferencia recibida', 'Acreditación'), outgoing si la empresa la envió ('Transferiste', 'Transferencia realizada', 'Enviaste'), null si no es claro.",
  "- check: foto de un cheque (papel o e-cheq). Completá totalAmountMinor (importe en números), bankName (banco emisor), checkNumber (número de cheque, solo dígitos), issueDate (fecha de emisión), checkDueDate (fecha de pago/cobro; si es cheque común sin fecha de pago usá la de emisión), issuerName (librador / firmante / titular de la cuenta) e issuerCuit si se ve.",
  "- invoice: factura A/B/C o nota de crédito/débito AFIP-ARCA. Completá los campos de comprobante (voucherType, pointOfSale, voucherNumber, CAE, CUIT emisor y receptor, neto, IVA, total).",
  "- receipt: ticket o recibo que no es factura AFIP.",
  "- unknown: cualquier otra cosa.",
  "Para bank_transfer y check dejá direction en null.",
].join("\n");

const PDF_INSTRUCTION =
  "Extraé el comprobante al esquema cerrado. No inventes importes, fechas, CUIT ni terceros. Si un dato no está, usá null. Los importes van en centavos como texto de dígitos. documentKind es invoice, receipt, bank_transfer, check o unknown.";

export async function extractReceipt(input: {
  readonly mediaType: string;
  readonly bytes: Uint8Array;
  readonly ai: AiExtractionSettings;
}): Promise<ExtractionDraft> {
  if (input.mediaType === "application/pdf") {
    const local = parseAfipInvoiceText(extractPdfText(input.bytes));
    if (local !== null) {
      return {
        extractorKind: "afip_pdf_local",
        modelName: null,
        pipelineVersion: LOCAL_PIPELINE_VERSION,
        schemaVersion: EXTRACTION_SCHEMA_VERSION,
        documentKind: "invoice",
        fields: local,
        status: "succeeded",
        errorCode: null,
        inputTokens: null,
        outputTokens: null,
      };
    }
  }
  if (!input.ai.enabled) {
    return skipped("ai_extraction_disabled");
  }
  if (input.ai.apiKey === undefined || input.ai.apiKey.trim() === "") {
    return skipped("no_ai_provider_configured");
  }
  return requestModel(input);
}

async function requestModel(input: {
  readonly mediaType: string;
  readonly bytes: Uint8Array;
  readonly ai: AiExtractionSettings;
}): Promise<ExtractionDraft> {
  const fetchImpl = input.ai.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.ai.timeoutMs);
  try {
    const response = await fetchImpl(`${input.ai.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${input.ai.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(requestBody(input)),
      signal: controller.signal,
    });
    if (!response.ok) {
      return failed("provider_http");
    }
    const payload = (await response.json()) as unknown;
    const parsed = parseCompletion(payload);
    if (parsed === null) {
      return failed("schema_rejected");
    }
    return {
      extractorKind: "openai_compatible",
      modelName: input.ai.model,
      pipelineVersion: AI_PIPELINE_VERSION,
      schemaVersion: EXTRACTION_SCHEMA_VERSION,
      documentKind: parsed.documentKind,
      fields: {
        ...emptyExtractedFields(),
        ...parsed.fields,
        currency: parsed.fields.currency ?? "ARS",
      },
      status: "succeeded",
      errorCode: null,
      inputTokens: parsed.inputTokens,
      outputTokens: parsed.outputTokens,
    };
  } catch (error) {
    if (isAbort(error)) {
      return failed("timeout");
    }
    return failed("provider_unreachable");
  } finally {
    clearTimeout(timer);
  }
}

export function requestBody(input: {
  mediaType: string;
  bytes: Uint8Array;
  ai: AiExtractionSettings;
}) {
  const image = input.mediaType.startsWith("image/");
  const text =
    input.mediaType === "application/pdf" ? extractPdfText(input.bytes).slice(0, 8000) : "";
  const instruction = image ? VISION_INSTRUCTION : PDF_INSTRUCTION;
  const content: unknown[] = [
    { type: "text", text: text === "" ? instruction : `${instruction}\n\n${text}` },
  ];
  if (image && input.bytes.byteLength <= 8 * 1024 * 1024) {
    const encoded = Buffer.from(input.bytes).toString("base64");
    content.push({
      type: "image_url",
      image_url: { url: `data:${input.mediaType};base64,${encoded}`, detail: "high" },
    });
  }
  return {
    model: input.ai.model,
    temperature: 0,
    messages: [{ role: "user", content }],
    response_format: {
      type: "json_schema",
      json_schema: { name: "AI_SCHEMA_RECEIPT_002", strict: true, schema: RECEIPT_SCHEMA },
    },
  };
}

const DATE_KEYS = new Set(["issueDate", "caeDueDate", "checkDueDate"]);
const AMOUNT_KEYS = new Set(["netAmountMinor", "vatAmountMinor", "totalAmountMinor"]);

export function parseCompletion(payload: unknown): {
  documentKind: ExtractionDocumentKind;
  fields: ExtractedDocumentFields;
  inputTokens: number | null;
  outputTokens: number | null;
} | null {
  if (payload === null || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const choices = record.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    return null;
  }
  const message = (choices[0] as { message?: { content?: unknown } }).message;
  const content = message?.content;
  if (typeof content !== "string") {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const body = parsed as Record<string, unknown>;
  const modelKind = legacyKind(body.documentKind);
  if (modelKind === null) {
    return null;
  }
  const next: Record<string, string | null> = { ...emptyExtractedFields() };
  for (const key of [...FIELD_KEYS, ...VISION_KEYS]) {
    const value = body[key];
    if (value === null || value === undefined) {
      if (value === undefined && (FIELD_KEYS as readonly string[]).includes(key)) {
        return null;
      }
      next[key] = null;
      continue;
    }
    if (typeof value !== "string" || value.length > 200) {
      return null;
    }
    if (AMOUNT_KEYS.has(key) && !/^\d+$/.test(value)) {
      return null;
    }
    if (DATE_KEYS.has(key) && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return null;
    }
    if (key === "currency" && value !== "ARS") {
      return null;
    }
    if (key === "direction" && value !== "issued" && value !== "received") {
      return null;
    }
    if (key === "transferDirection" && value !== "incoming" && value !== "outgoing") {
      return null;
    }
    next[key] = value.trim() === "" ? null : value.trim();
  }
  if (modelKind === "bank_transfer" || modelKind === "check") {
    next.paymentKind = modelKind;
    next.direction = null;
    if (modelKind === "check") {
      next.transferDirection = null;
      next.checkNumber = next.checkNumber?.replace(/\D/g, "") || null;
    }
  } else {
    for (const key of VISION_KEYS) {
      delete next[key];
    }
  }
  const usage = record.usage;
  return {
    documentKind: storedKind(modelKind),
    fields: next as ExtractedDocumentFields,
    inputTokens: tokenCount(usage, "prompt_tokens"),
    outputTokens: tokenCount(usage, "completion_tokens"),
  };
}

/** The model may still answer with the first schema's "transfer". */
function legacyKind(value: unknown): ModelKind | null {
  if (value === "transfer") {
    return "bank_transfer";
  }
  return typeof value === "string" && (MODEL_KINDS as readonly string[]).includes(value)
    ? (value as ModelKind)
    : null;
}

/** documents.document_extraction keeps its four kinds; a check is a receipt with paymentKind. */
function storedKind(kind: ModelKind): ExtractionDocumentKind {
  switch (kind) {
    case "bank_transfer":
      return "transfer";
    case "check":
      return "receipt";
    default:
      return kind;
  }
}

function tokenCount(usage: unknown, key: string): number | null {
  if (usage === null || typeof usage !== "object") {
    return null;
  }
  const value = (usage as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

function skipped(errorCode: string): ExtractionDraft {
  return {
    extractorKind: "openai_compatible",
    modelName: null,
    pipelineVersion: AI_PIPELINE_VERSION,
    schemaVersion: EXTRACTION_SCHEMA_VERSION,
    documentKind: "unknown",
    fields: emptyExtractedFields(),
    status: "skipped",
    errorCode,
    inputTokens: null,
    outputTokens: null,
  };
}

function failed(errorCode: string): ExtractionDraft {
  return { ...skipped(errorCode), status: "failed" };
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}
