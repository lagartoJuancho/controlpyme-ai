import { describe, expect, it } from "vitest";
import {
  type EvidenceIdentity,
  type EvidenceReference,
  type EvidenceType,
  type TypedEvidenceLink,
  validateEvidenceIdentity,
  validateEvidenceReference,
  validateTypedEvidenceLink,
} from "@controlpyme/contracts";

describe("Evidence identity validation", () => {
  it("should validate user input evidence", () => {
    const evidence: EvidenceIdentity = {
      id: "ev-123",
      type: "USER_INPUT",
      created_at: "2024-01-15T10:30:00Z",
    };
    expect(validateEvidenceIdentity(evidence)).toBe(true);
  });

  it("should validate document evidence", () => {
    const evidence: EvidenceIdentity = {
      id: "ev-456",
      type: "DOCUMENT",
      created_at: "2024-01-15T10:30:00Z",
    };
    expect(validateEvidenceIdentity(evidence)).toBe(true);
  });

  it("should validate human confirmation evidence", () => {
    const evidence: EvidenceIdentity = {
      id: "ev-789",
      type: "HUMAN_CONFIRMATION",
      created_at: "2024-01-15T10:30:00Z",
    };
    expect(validateEvidenceIdentity(evidence)).toBe(true);
  });

  it("should validate all evidence types", () => {
    const types: EvidenceType[] = [
      "USER_INPUT",
      "MESSAGE",
      "DOCUMENT",
      "EXTERNAL_RECORD",
      "OCR_RESULT",
      "TRANSCRIPT",
      "HUMAN_CONFIRMATION",
      "SYSTEM_DERIVATION",
    ];

    for (const type of types) {
      const evidence: EvidenceIdentity = {
        id: `ev-${type}`,
        type,
        created_at: "2024-01-15T10:30:00Z",
      };
      expect(validateEvidenceIdentity(evidence)).toBe(true);
    }
  });

  it("should reject null", () => {
    expect(validateEvidenceIdentity(null)).toBe(false);
  });

  it("should reject missing id", () => {
    const evidence = {
      type: "USER_INPUT",
      created_at: "2024-01-15T10:30:00Z",
    };
    expect(validateEvidenceIdentity(evidence)).toBe(false);
  });

  it("should reject empty id", () => {
    const evidence = {
      id: "",
      type: "USER_INPUT",
      created_at: "2024-01-15T10:30:00Z",
    };
    expect(validateEvidenceIdentity(evidence)).toBe(false);
  });

  it("should reject invalid type", () => {
    const evidence = {
      id: "ev-123",
      type: "INVALID",
      created_at: "2024-01-15T10:30:00Z",
    };
    expect(validateEvidenceIdentity(evidence)).toBe(false);
  });

  it("should reject invalid date", () => {
    const evidence = {
      id: "ev-123",
      type: "USER_INPUT",
      created_at: "not-a-date",
    };
    expect(validateEvidenceIdentity(evidence)).toBe(false);
  });

  it("should reject missing created_at", () => {
    const evidence = {
      id: "ev-123",
      type: "USER_INPUT",
    };
    expect(validateEvidenceIdentity(evidence)).toBe(false);
  });
});

describe("Evidence reference validation", () => {
  it("should validate minimal reference", () => {
    const reference: EvidenceReference = {
      evidence_id: "ev-123",
    };
    expect(validateEvidenceReference(reference)).toBe(true);
  });

  it("should validate reference with artifact", () => {
    const reference: EvidenceReference = {
      evidence_id: "ev-123",
      artifact_type: "invoice",
      artifact_id: "inv-456",
    };
    expect(validateEvidenceReference(reference)).toBe(true);
  });

  it("should validate reference with SHA-256", () => {
    const reference: EvidenceReference = {
      evidence_id: "ev-123",
      artifact_sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    };
    expect(validateEvidenceReference(reference)).toBe(true);
  });

  it("should validate complete reference", () => {
    const reference: EvidenceReference = {
      evidence_id: "ev-123",
      artifact_type: "invoice",
      artifact_id: "inv-456",
      artifact_sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    };
    expect(validateEvidenceReference(reference)).toBe(true);
  });

  it("should reject null", () => {
    expect(validateEvidenceReference(null)).toBe(false);
  });

  it("should reject missing evidence_id", () => {
    const reference = {
      artifact_type: "invoice",
    };
    expect(validateEvidenceReference(reference)).toBe(false);
  });

  it("should reject empty evidence_id", () => {
    const reference = {
      evidence_id: "",
    };
    expect(validateEvidenceReference(reference)).toBe(false);
  });

  it("should reject invalid SHA-256 (too short)", () => {
    const reference = {
      evidence_id: "ev-123",
      artifact_sha256: "abc123",
    };
    expect(validateEvidenceReference(reference)).toBe(false);
  });

  it("should reject invalid SHA-256 (non-hex)", () => {
    const reference = {
      evidence_id: "ev-123",
      artifact_sha256: "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz",
    };
    expect(validateEvidenceReference(reference)).toBe(false);
  });
});

describe("Typed evidence link validation", () => {
  it("should validate minimal link", () => {
    const link: TypedEvidenceLink = {
      evidence_id: "ev-123",
      purpose: "sale_confirmation",
    };
    expect(validateTypedEvidenceLink(link)).toBe(true);
  });

  it("should validate link with field path", () => {
    const link: TypedEvidenceLink = {
      evidence_id: "ev-123",
      purpose: "customer_identification",
      field_path: "customer.tax_id",
    };
    expect(validateTypedEvidenceLink(link)).toBe(true);
  });

  it("should reject null", () => {
    expect(validateTypedEvidenceLink(null)).toBe(false);
  });

  it("should reject missing evidence_id", () => {
    const link = {
      purpose: "test",
    };
    expect(validateTypedEvidenceLink(link)).toBe(false);
  });

  it("should reject empty evidence_id", () => {
    const link = {
      evidence_id: "",
      purpose: "test",
    };
    expect(validateTypedEvidenceLink(link)).toBe(false);
  });

  it("should reject missing purpose", () => {
    const link = {
      evidence_id: "ev-123",
    };
    expect(validateTypedEvidenceLink(link)).toBe(false);
  });

  it("should reject empty purpose", () => {
    const link = {
      evidence_id: "ev-123",
      purpose: "",
    };
    expect(validateTypedEvidenceLink(link)).toBe(false);
  });

  it("should reject non-string field_path", () => {
    const link = {
      evidence_id: "ev-123",
      purpose: "test",
      field_path: 123,
    };
    expect(validateTypedEvidenceLink(link)).toBe(false);
  });
});
