import { describe, expect, it } from "vitest";
import {
  type FinancialAuditEvent,
  type SecurityAuditEvent,
  isFinancialAuditEvent,
  isSecurityAuditEvent,
  rejectTelemetryAsAudit,
  validateFinancialAuditEvent,
  validateMaterialAuditEvent,
  validateSecurityAuditEvent,
} from "@controlpyme/contracts";

function baseFinancial(overrides: Partial<FinancialAuditEvent> = {}): FinancialAuditEvent {
  return {
    domain: "FINANCIAL",
    event_id: "ae-1",
    workspace_id: "ws-1",
    recorded_at: "2024-01-15T10:30:00.000Z",
    actor: { type: "HUMAN", id: "user-1" },
    channel: { type: "WEB" },
    command_id: "cmd-1",
    correlation_id: "corr-1",
    event_ordinal: 0,
    action_family: "AUD-CREATE",
    action: "sale.create",
    subject: {
      subject_type: "sale",
      subject_id: "sale-1",
      workspace_id: "ws-1",
    },
    before_after: {
      before: null,
      after: {
        schema_version: "sale.material.v1",
        data: { amount_minor: "1000", currency: "ARS" },
      },
    },
    is_material_confirmation: true,
    is_derived: false,
    outcome: "COMMITTED",
    ...overrides,
  };
}

function baseSecurity(overrides: Partial<SecurityAuditEvent> = {}): SecurityAuditEvent {
  return {
    domain: "SECURITY",
    event_id: "se-1",
    workspace_id: "ws-1",
    recorded_at: "2024-01-15T10:30:00.000Z",
    actor: { type: "HUMAN", id: "user-1" },
    channel: { type: "WEB" },
    correlation_id: "corr-1",
    action: "authz.denied",
    outcome: "DENIED",
    ...overrides,
  };
}

describe("FinancialAuditEvent validation", () => {
  it("accepts a minimal valid material create event", () => {
    expect(validateFinancialAuditEvent(baseFinancial())).toBe(true);
    expect(isFinancialAuditEvent(baseFinancial())).toBe(true);
  });

  it("rejects missing correlation_id", () => {
    const event = { ...baseFinancial(), correlation_id: undefined };
    expect(validateFinancialAuditEvent(event)).toBe(false);
  });

  it("rejects empty correlation_id", () => {
    expect(validateFinancialAuditEvent(baseFinancial({ correlation_id: "" }))).toBe(false);
  });

  it("rejects derived event without causation_id", () => {
    expect(
      validateFinancialAuditEvent(
        baseFinancial({
          is_derived: true,
          is_material_confirmation: false,
          actor: { type: "SYSTEM", id: "rules" },
          channel: { type: "SYSTEM" },
          action_family: "AUD-RELATION",
          action: "commission.generate",
        }),
      ),
    ).toBe(false);
  });

  it("accepts derived event with causation_id", () => {
    expect(
      validateFinancialAuditEvent(
        baseFinancial({
          is_derived: true,
          is_material_confirmation: false,
          causation_id: "cmd-parent",
          actor: { type: "SYSTEM", id: "rules" },
          channel: { type: "SYSTEM" },
          action_family: "AUD-RELATION",
          action: "commission.generate",
          rule_version: { rule_id: "commission.proportional-net", version: 1 },
        }),
      ),
    ).toBe(true);
  });

  it("rejects invalid event_ordinal", () => {
    expect(validateFinancialAuditEvent(baseFinancial({ event_ordinal: -1 }))).toBe(false);
    expect(validateFinancialAuditEvent(baseFinancial({ event_ordinal: 1.5 }))).toBe(false);
  });

  it("rejects malformed before/after snapshot", () => {
    expect(
      validateFinancialAuditEvent(
        baseFinancial({
          before_after: {
            before: null,
            after: { schema_version: "not-a-version", data: {} },
          },
        }),
      ),
    ).toBe(false);
  });

  it("rejects ORM-like class instance in snapshot data", () => {
    class FakeOrmEntity {
      amount = 100;
    }
    const event = {
      ...baseFinancial(),
      before_after: {
        before: null,
        after: {
          schema_version: "sale.material.v1",
          data: new FakeOrmEntity(),
        },
      },
    };
    expect(validateFinancialAuditEvent(event)).toBe(false);
  });

  it("rejects AI as material confirmer", () => {
    expect(
      validateFinancialAuditEvent(
        baseFinancial({
          actor: { type: "AI", id: "model-1" },
          channel: { type: "SYSTEM" },
          is_material_confirmation: true,
        }),
      ),
    ).toBe(false);
  });

  it("allows AI proposal event that is not material confirmation", () => {
    expect(
      validateFinancialAuditEvent(
        baseFinancial({
          actor: { type: "AI", id: "model-1" },
          channel: { type: "SYSTEM" },
          is_material_confirmation: false,
          action_family: "AUD-AI",
          action: "ai.proposal.created",
          subject: {
            subject_type: "ai_proposal",
            subject_id: "prop-1",
            workspace_id: "ws-1",
          },
        }),
      ),
    ).toBe(true);
  });

  it("rejects invalid actor/channel combination AI+WEB", () => {
    expect(
      validateFinancialAuditEvent(
        baseFinancial({
          actor: { type: "AI", id: "model-1" },
          channel: { type: "WEB" },
          is_material_confirmation: false,
        }),
      ),
    ).toBe(false);
  });

  it("rejects telemetry domain masquerading as financial", () => {
    expect(validateFinancialAuditEvent({ ...baseFinancial(), domain: "TELEMETRY" })).toBe(false);
  });
});

describe("SecurityAuditEvent validation", () => {
  it("accepts a valid security event", () => {
    expect(validateSecurityAuditEvent(baseSecurity())).toBe(true);
    expect(isSecurityAuditEvent(baseSecurity())).toBe(true);
  });

  it("rejects financial before_after on security events", () => {
    const event = {
      ...baseSecurity(),
      before_after: {
        before: null,
        after: { schema_version: "sale.material.v1", data: { x: 1 } },
      },
    };
    expect(validateSecurityAuditEvent(event)).toBe(false);
  });

  it("rejects financial action_family on security events", () => {
    const event = { ...baseSecurity(), action_family: "AUD-CREATE" };
    expect(validateSecurityAuditEvent(event)).toBe(false);
  });

  it("is not a FinancialAuditEvent", () => {
    expect(isFinancialAuditEvent(baseSecurity())).toBe(false);
    expect(isSecurityAuditEvent(baseFinancial())).toBe(false);
  });
});

describe("Material audit vs telemetry", () => {
  it("rejects telemetry domains", () => {
    expect(rejectTelemetryAsAudit("TELEMETRY")).toBe(false);
    expect(rejectTelemetryAsAudit("OBSERVABILITY")).toBe(false);
    expect(rejectTelemetryAsAudit("LOG")).toBe(false);
    expect(rejectTelemetryAsAudit("FINANCIAL")).toBe(true);
    expect(rejectTelemetryAsAudit("SECURITY")).toBe(true);
  });

  it("validateMaterialAuditEvent discriminates domains", () => {
    expect(validateMaterialAuditEvent(baseFinancial())).toBe(true);
    expect(validateMaterialAuditEvent(baseSecurity())).toBe(true);
    expect(validateMaterialAuditEvent({ ...baseFinancial(), domain: "LOG" })).toBe(false);
    expect(validateMaterialAuditEvent({ domain: "METRIC" })).toBe(false);
  });
});
