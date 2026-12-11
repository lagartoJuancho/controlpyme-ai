/**
 * Property tests for AuditEvent ordering/validation/serialization (EP-14-006 / #76).
 * Uses deterministic exhaustive generators — same style as money.property.test.ts.
 */
import { describe, expect, it } from "vitest";
import {
  type ActorType,
  type AuditActionFamily,
  type ChannelType,
  type FinancialAuditEvent,
  type KnownAuditSubjectType,
  knownAuditSubjectTypes,
  parseAuditEvent,
  serializeAuditEvent,
  validateFinancialAuditEvent,
  validateOrdinalSequence,
} from "@controlpyme/contracts";

const ACTOR_TYPES: ActorType[] = ["HUMAN", "SYSTEM", "AI", "EXTERNAL"];
const CHANNEL_TYPES: ChannelType[] = ["WEB", "WHATSAPP", "TELEGRAM", "IMPORT", "SYSTEM", "API"];
const ACTION_FAMILIES: AuditActionFamily[] = [
  "AUD-CREATE",
  "AUD-UPDATE",
  "AUD-RELATION",
  "AUD-MONEY",
  "AUD-CORRECTION",
  "AUD-DOCUMENT",
  "AUD-AI",
  "AUD-CONFIG",
  "AUD-ACCESS",
  "AUD-INTEGRITY",
];

const INVALID_ACTOR_CHANNELS: Array<[ActorType, ChannelType]> = [
  ["AI", "WEB"],
  ["AI", "WHATSAPP"],
  ["AI", "TELEGRAM"],
];

function compatibleChannel(actor: ActorType, channel: ChannelType): boolean {
  return !INVALID_ACTOR_CHANNELS.some(([a, c]) => a === actor && c === channel);
}

function* ordinalSequences(): Generator<number[]> {
  yield [];
  yield [0];
  yield [0, 1];
  yield [0, 1, 2, 3, 4];
  yield [1, 2, 3];
  yield [0, 2];
  yield [0, 1, 1];
  yield [-1, 0];
}

function buildEvent(input: {
  actor: ActorType;
  channel: ChannelType;
  ordinal: number;
  family: AuditActionFamily;
  subject: KnownAuditSubjectType;
  derived: boolean;
  confirmation: boolean;
  withCorrelation: boolean;
  withCausation: boolean;
}): FinancialAuditEvent {
  return {
    domain: "FINANCIAL",
    event_id: `ae-${input.actor}-${input.ordinal}`,
    workspace_id: "ws-prop",
    recorded_at: "2024-03-01T00:00:00.000Z",
    actor: { type: input.actor, id: `${input.actor.toLowerCase()}-1` },
    channel: { type: input.channel },
    command_id: "cmd-prop",
    correlation_id: input.withCorrelation ? "corr-prop" : "",
    ...(input.withCausation ? { causation_id: "cmd-cause" } : {}),
    event_ordinal: input.ordinal,
    action_family: input.family,
    action: `${input.subject}.probe`,
    subject: {
      subject_type: input.subject,
      subject_id: `${input.subject}-1`,
      workspace_id: "ws-prop",
    },
    before_after: {
      before: null,
      after: {
        schema_version: "sale.material.v1",
        data: { probe: true, ordinal: input.ordinal },
      },
    },
    is_material_confirmation: input.confirmation,
    is_derived: input.derived,
    outcome: "COMMITTED",
  };
}

describe("AuditEvent property tests", () => {
  it("validateOrdinalSequence matches consecutive-from-zero rule across samples", () => {
    for (const seq of ordinalSequences()) {
      const expected = seq.length === 0 || (seq[0] === 0 && seq.every((v, i) => v === i));
      expect(validateOrdinalSequence(seq)).toBe(expected);
    }
  });

  it("serialize/parse is identity for compatible actor/channel/subject samples", () => {
    const subjects = knownAuditSubjectTypes.slice(0, 8);
    for (const actor of ACTOR_TYPES) {
      for (const channel of CHANNEL_TYPES) {
        if (!compatibleChannel(actor, channel)) {
          continue;
        }
        for (const family of ACTION_FAMILIES) {
          for (const subject of subjects) {
            const confirmation = actor !== "AI";
            const event = buildEvent({
              actor,
              channel,
              ordinal: 0,
              family,
              subject,
              derived: false,
              confirmation,
              withCorrelation: true,
              withCausation: false,
            });
            expect(validateFinancialAuditEvent(event)).toBe(true);
            const restored = parseAuditEvent(serializeAuditEvent(event));
            expect(restored).toEqual(event);
            expect(serializeAuditEvent(restored as FinancialAuditEvent)).toBe(
              serializeAuditEvent(event),
            );
          }
        }
      }
    }
  });

  it("rejects missing correlation and missing causation when derived across samples", () => {
    for (const actor of ACTOR_TYPES) {
      for (const channel of CHANNEL_TYPES) {
        if (!compatibleChannel(actor, channel)) {
          continue;
        }
        const missingCorrelation = buildEvent({
          actor,
          channel,
          ordinal: 0,
          family: "AUD-CREATE",
          subject: "sale",
          derived: false,
          confirmation: actor !== "AI",
          withCorrelation: false,
          withCausation: false,
        });
        expect(validateFinancialAuditEvent(missingCorrelation)).toBe(false);

        const missingCausation = buildEvent({
          actor,
          channel,
          ordinal: 1,
          family: "AUD-RELATION",
          subject: "commission",
          derived: true,
          confirmation: false,
          withCorrelation: true,
          withCausation: false,
        });
        expect(validateFinancialAuditEvent(missingCausation)).toBe(false);

        const okDerived = buildEvent({
          actor,
          channel,
          ordinal: 1,
          family: "AUD-RELATION",
          subject: "commission",
          derived: true,
          confirmation: false,
          withCorrelation: true,
          withCausation: true,
        });
        expect(validateFinancialAuditEvent(okDerived)).toBe(true);
      }
    }
  });

  it("never allows AI material confirmation across channel samples", () => {
    for (const channel of CHANNEL_TYPES) {
      if (!compatibleChannel("AI", channel)) {
        const event = buildEvent({
          actor: "AI",
          channel,
          ordinal: 0,
          family: "AUD-AI",
          subject: "ai_proposal",
          derived: false,
          confirmation: true,
          withCorrelation: true,
          withCausation: false,
        });
        expect(validateFinancialAuditEvent(event)).toBe(false);
        continue;
      }
      const confirming = buildEvent({
        actor: "AI",
        channel,
        ordinal: 0,
        family: "AUD-AI",
        subject: "ai_proposal",
        derived: false,
        confirmation: true,
        withCorrelation: true,
        withCausation: false,
      });
      expect(validateFinancialAuditEvent(confirming)).toBe(false);

      const proposing = buildEvent({
        actor: "AI",
        channel,
        ordinal: 0,
        family: "AUD-AI",
        subject: "ai_proposal",
        derived: false,
        confirmation: false,
        withCorrelation: true,
        withCausation: false,
      });
      expect(validateFinancialAuditEvent(proposing)).toBe(true);
    }
  });
});
