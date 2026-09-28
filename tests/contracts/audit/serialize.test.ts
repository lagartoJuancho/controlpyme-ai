import { describe, expect, it } from "vitest";
import {
  type FinancialAuditEvent,
  type SecurityAuditEvent,
  auditSerializationEquals,
  parseAuditEvent,
  roundTripAuditEvent,
  serializeAuditEvent,
} from "@controlpyme/contracts";

function financialEvent(overrides: Partial<FinancialAuditEvent> = {}): FinancialAuditEvent {
  return {
    domain: "FINANCIAL",
    event_id: "ae-ser-1",
    workspace_id: "ws-1",
    recorded_at: "2024-06-01T12:00:00.000Z",
    actor: {
      type: "HUMAN",
      id: "user-9",
      snapshot: { display_name: "Ada", email: "ada@example.com" },
    },
    channel: { type: "WEB", metadata: { user_agent: "test" } },
    command_id: "cmd-9",
    correlation_id: "corr-9",
    causation_id: "cmd-8",
    event_ordinal: 2,
    action_family: "AUD-UPDATE",
    action: "sale.correct",
    subject: {
      subject_type: "sale",
      subject_id: "sale-9",
      workspace_id: "ws-1",
    },
    before_after: {
      before: {
        schema_version: "sale.material.v1",
        data: { amount_minor: "1000", currency: "ARS", note: "a" },
      },
      after: {
        schema_version: "sale.material.v1",
        data: { currency: "ARS", amount_minor: "1200", note: "b" },
      },
    },
    reason: "typo",
    is_material_confirmation: true,
    is_derived: false,
    outcome: "COMMITTED",
    metadata: { z: 1, a: 2 },
    ...overrides,
  };
}

describe("AuditEvent deterministic serialization", () => {
  it("round-trips a financial event", () => {
    const original = financialEvent();
    const restored = roundTripAuditEvent(original);
    expect(restored).toEqual(original);
  });

  it("produces stable key order regardless of insertion order", () => {
    const a = serializeAuditEvent(financialEvent());
    const b = serializeAuditEvent(
      financialEvent({
        metadata: { a: 2, z: 1 },
      }),
    );
    expect(a).toBe(b);
    expect(a.indexOf('"a":2')).toBeLessThan(a.indexOf('"z":1'));
  });

  it("parses only after validation", () => {
    expect(() => parseAuditEvent("{")).toThrow(/valid JSON/);
    expect(() => parseAuditEvent(JSON.stringify({ domain: "TELEMETRY" }))).toThrow(/validation/);
    expect(() =>
      parseAuditEvent(
        JSON.stringify({
          ...financialEvent(),
          correlation_id: "",
        }),
      ),
    ).toThrow(/validation/);
  });

  it("rejects serializing invalid events", () => {
    const invalid = financialEvent({ correlation_id: "" });
    expect(() => serializeAuditEvent(invalid)).toThrow(/invalid/);
  });

  it("distinguishes financial and security wire forms", () => {
    const security: SecurityAuditEvent = {
      domain: "SECURITY",
      event_id: "se-1",
      recorded_at: "2024-06-01T12:00:00.000Z",
      actor: { type: "SYSTEM", id: "gateway" },
      channel: { type: "API" },
      correlation_id: "corr-sec",
      action: "session.revoked",
      outcome: "RECORDED",
    };
    const finWire = serializeAuditEvent(financialEvent());
    const secWire = serializeAuditEvent(security);
    expect(finWire).toContain('"domain":"FINANCIAL"');
    expect(secWire).toContain('"domain":"SECURITY"');
    expect(secWire).not.toContain("before_after");
    expect(auditSerializationEquals(finWire, secWire)).toBe(false);
  });
});
