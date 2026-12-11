import type pg from "pg";
import { describe, expect, it } from "vitest";
import { emptyExtractedFields, EXTRACTION_SCHEMA_VERSION } from "./document-extraction.js";
import { saveDocumentExtraction, type ExtractionDraft } from "./document-extraction-store.js";

const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const DOCUMENT = "88888888-8888-4888-8888-888888888888";

describe("saveDocumentExtraction", () => {
  it("stores issued when the company CUIT is the issuer and suggests the customer", async () => {
    const saved = await save(company("30-71234567-8"), parties(), {
      issuerCuit: "30712345678",
      recipientCuit: "20-12345678-6",
      direction: null,
    });
    expect(saved.fields.direction).toBe("issued");
    expect(saved.suggestedPartyId).toBe("customer");
    expect(saved.financialMovementCreated).toBe(false);
  });

  it("stores received when the company CUIT is the recipient and suggests the supplier", async () => {
    const saved = await save(company("30-71234567-8"), parties(), {
      issuerCuit: "27-00000000-4",
      recipientCuit: "30712345678",
      direction: "issued",
    });
    expect(saved.fields.direction).toBe("received");
    expect(saved.suggestedPartyId).toBe("supplier");
  });

  it("keeps a null direction when the company has no CUIT or neither side matches", async () => {
    const foreign = {
      issuerCuit: "27-00000000-4",
      recipientCuit: "20-12345678-6",
      direction: null,
    };
    expect((await save(company(null), parties(), foreign)).fields.direction).toBeNull();
    expect((await save(company("30-71234567-8"), parties(), foreign)).fields.direction).toBeNull();
  });
});

function company(taxId: string | null): { tax_id: string | null }[] {
  return [{ tax_id: taxId }];
}

function parties() {
  return [
    { party_id: "company-party", tax_id: "30712345678", customer: false, supplier: false },
    { party_id: "customer", tax_id: "20123456786", customer: true, supplier: false },
    { party_id: "supplier", tax_id: "27000000004", customer: false, supplier: true },
  ];
}

async function save(
  companyRows: { tax_id: string | null }[],
  partyRows: {
    party_id: string;
    tax_id: string | null;
    customer: boolean;
    supplier: boolean;
  }[],
  fields: Partial<ReturnType<typeof emptyExtractedFields>>,
) {
  let stored: { fields: ReturnType<typeof emptyExtractedFields>; suggestedPartyId: string | null } =
    {
      fields: emptyExtractedFields(),
      suggestedPartyId: null,
    };
  const client = {
    async query(sql: string, params?: unknown[]) {
      if (sql.includes("SHOW transaction_isolation")) {
        return { rows: [{ transaction_isolation: "read committed" }], rowCount: 1 };
      }
      if (sql.includes("FROM organization.company")) {
        return { rows: companyRows, rowCount: companyRows.length };
      }
      if (sql.includes("FROM parties.party")) {
        return { rows: partyRows, rowCount: partyRows.length };
      }
      if (sql.includes("UPDATE documents.document")) {
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO documents.document_extraction")) {
        stored = {
          fields: JSON.parse(String(params?.[8])) as ReturnType<typeof emptyExtractedFields>,
          suggestedPartyId: (params?.[10] ?? null) as string | null,
        };
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
    release() {},
  };
  const pool = {
    connect: async () => client,
  } as unknown as pg.Pool;
  const draft: ExtractionDraft = {
    extractorKind: "afip_pdf_local",
    modelName: null,
    pipelineVersion: "afip-pdf-local-1",
    schemaVersion: EXTRACTION_SCHEMA_VERSION,
    documentKind: "invoice",
    fields: { ...emptyExtractedFields(), ...fields },
    status: "succeeded",
    errorCode: null,
    inputTokens: null,
    outputTokens: null,
  };
  const result = await saveDocumentExtraction(pool, {
    workspaceId: WORKSPACE,
    documentId: DOCUMENT,
    draft,
  });
  return { ...stored, financialMovementCreated: result.financialMovementCreated };
}
