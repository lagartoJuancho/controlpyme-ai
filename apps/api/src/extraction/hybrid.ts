/**
 * Hybrid receipt extractor. Level 1 is the local AFIP/ARCA parser. Level 2 is
 * an OpenAI-compatible chat completion with a closed schema. A missing API key
 * skips the model and leaves the document for a person (D-AI-046, D-WA-005).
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

export const AI_PIPELINE_VERSION = "openai-compatible-1";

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

const INVOICE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    documentKind: { type: "string", enum: ["invoice", "transfer", "receipt", "unknown"] },
    ...Object.fromEntries(
      FIELD_KEYS.filter((key) => key !== "currency" && key !== "direction").map((key) => [
        key,
        { type: ["string", "null"] },
      ]),
    ),
    currency: { type: ["string", "null"], enum: ["ARS", null] },
    direction: { type: ["string", "null"], enum: ["issued", "received", null] },
  },
  required: ["documentKind", ...FIELD_KEYS],
} as const;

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
    const response = await fetchImpl(`${input.ai.baseUrl}/chat/completions`, {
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

function requestBody(input: { mediaType: string; bytes: Uint8Array; ai: AiExtractionSettings }) {
  const instruction =
    "Extraé el comprobante al esquema cerrado. No inventes importes, fechas, CUIT ni terceros. Si un dato no está, usá null. Los importes van en centavos como texto de dígitos. documentKind es invoice, transfer, receipt o unknown.";
  const text =
    input.mediaType === "application/pdf" ? extractPdfText(input.bytes).slice(0, 8000) : "";
  const content: unknown[] = [
    { type: "text", text: text === "" ? instruction : `${instruction}\n\n${text}` },
  ];
  if (input.mediaType.startsWith("image/") && input.bytes.byteLength <= 8 * 1024 * 1024) {
    const encoded = Buffer.from(input.bytes).toString("base64");
    content.push({
      type: "image_url",
      image_url: { url: `data:${input.mediaType};base64,${encoded}` },
    });
  }
  return {
    model: input.ai.model,
    temperature: 0,
    messages: [{ role: "user", content }],
    response_format: {
      type: "json_schema",
      json_schema: { name: "AI_SCHEMA_INVOICE_001", strict: true, schema: INVOICE_SCHEMA },
    },
  };
}

function parseCompletion(payload: unknown): {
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
  const documentKind = body.documentKind;
  if (
    documentKind !== "invoice" &&
    documentKind !== "transfer" &&
    documentKind !== "receipt" &&
    documentKind !== "unknown"
  ) {
    return null;
  }
  const fields = emptyExtractedFields();
  const next: Record<string, string | null> = { ...fields };
  for (const key of FIELD_KEYS) {
    const value = body[key];
    if (value === null) {
      next[key] = null;
      continue;
    }
    if (typeof value !== "string" || value.length > 200) {
      return null;
    }
    if (
      (key === "netAmountMinor" || key === "vatAmountMinor" || key === "totalAmountMinor") &&
      !/^\d+$/.test(value)
    ) {
      return null;
    }
    if ((key === "issueDate" || key === "caeDueDate") && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return null;
    }
    if (key === "currency" && value !== "ARS") {
      return null;
    }
    if (key === "direction" && value !== "issued" && value !== "received") {
      return null;
    }
    next[key] = value;
  }
  const usage = record.usage;
  return {
    documentKind,
    fields: next as ExtractedDocumentFields,
    inputTokens: tokenCount(usage, "prompt_tokens"),
    outputTokens: tokenCount(usage, "completion_tokens"),
  };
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
