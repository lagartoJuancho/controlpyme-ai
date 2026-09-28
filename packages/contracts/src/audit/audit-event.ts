/**
 * Material AuditEvent contracts — Financial vs Security.
 * EP-14-006, D-AUD-001…025, D-AUD-060, D-AUD-065, D-ARCH-075…084, D-ARCH-087, D-ARCH-269.
 *
 * Financial Audit records material domain history.
 * Security Audit records security/authorization history.
 * Neither is technical telemetry/observability (D-ARCH-280, D-AUD-025).
 */

import { type Actor, invariantAiNotHumanConfirmation, validateActor } from "./actor.js";
import { type Channel, validateActorChannelCombination, validateChannel } from "./channel.js";
import { validateCommandIdentity } from "./correlation.js";
import { type TypedEvidenceLink, validateTypedEvidenceLink } from "./evidence.js";
import { isJsonValue, type JsonObject } from "./json-value.js";
import { type EventOrdinal, validateEventOrdinal } from "./ordinal.js";
import { type RuleVersion, validateRuleVersion } from "./rule-version.js";
import { type BeforeAfterSnapshot, validateBeforeAfterSnapshot } from "./snapshot.js";
import { type SubjectReference, validateSubjectReference } from "./subject.js";

export const auditDomains = ["FINANCIAL", "SECURITY"] as const;
export type AuditDomain = (typeof auditDomains)[number];

/** Forbidden domains — telemetry must not masquerade as Audit (D-AUD-025, D-ARCH-280). */
export const nonAuditDomains = ["TELEMETRY", "OBSERVABILITY", "LOG", "METRIC", "TRACE"] as const;

export const auditActionFamilies = [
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
] as const;

export type AuditActionFamily = (typeof auditActionFamilies)[number];

export const financialAuditOutcomes = ["COMMITTED", "REJECTED_NO_FACT"] as const;
export type FinancialAuditOutcome = (typeof financialAuditOutcomes)[number];

/**
 * Material Financial AuditEvent (append-oriented contract; no DB in this issue).
 * Carries actor, channel, causal IDs and logical order without technical logs.
 */
export interface FinancialAuditEvent {
  readonly domain: "FINANCIAL";
  readonly event_id: string;
  readonly workspace_id: string;
  readonly recorded_at: string;
  readonly actor: Actor;
  readonly channel: Channel;
  readonly command_id: string;
  readonly correlation_id: string;
  readonly causation_id?: string;
  readonly event_ordinal: EventOrdinal;
  readonly action_family: AuditActionFamily;
  readonly action: string;
  readonly subject: SubjectReference;
  readonly before_after?: BeforeAfterSnapshot;
  readonly rule_version?: RuleVersion;
  readonly evidence_links?: readonly TypedEvidenceLink[];
  readonly reason?: string;
  /** True when this event records human (or system-authorized) material confirmation. */
  readonly is_material_confirmation: boolean;
  /**
   * True when the event is a deterministic consequence of another command/event.
   * When true, causation_id is required (D-AUD-008, D-AUD-014).
   */
  readonly is_derived: boolean;
  readonly outcome: FinancialAuditOutcome;
  /** Optional non-financial metadata; must remain JSON-compatible (no ORM dumps). */
  readonly metadata?: JsonObject;
}

/**
 * Security AuditEvent — related to but not merged with Financial Audit (D-AUD-060, D-ARCH-087, D-ARCH-269).
 * Must not carry financial before/after semantic snapshots.
 */
export interface SecurityAuditEvent {
  readonly domain: "SECURITY";
  readonly event_id: string;
  readonly workspace_id?: string;
  readonly recorded_at: string;
  readonly actor: Actor;
  readonly channel: Channel;
  readonly command_id?: string;
  readonly correlation_id: string;
  readonly causation_id?: string;
  readonly action: string;
  readonly subject?: SubjectReference;
  readonly reason?: string;
  readonly outcome: "RECORDED" | "DENIED" | "ALERT";
  readonly metadata?: JsonObject;
}

export type MaterialAuditEvent = FinancialAuditEvent | SecurityAuditEvent;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isIsoInstant(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) {
    return false;
  }
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
}

function isForbiddenAuditDomain(domain: unknown): boolean {
  return typeof domain === "string" && (nonAuditDomains as readonly string[]).includes(domain);
}

export function isFinancialAuditEvent(value: unknown): value is FinancialAuditEvent {
  return validateFinancialAuditEvent(value);
}

export function isSecurityAuditEvent(value: unknown): value is SecurityAuditEvent {
  return validateSecurityAuditEvent(value);
}

export function isMaterialAuditEvent(value: unknown): value is MaterialAuditEvent {
  return isFinancialAuditEvent(value) || isSecurityAuditEvent(value);
}

/**
 * Fail closed: telemetry/observability domains are never material AuditEvents.
 */
export function rejectTelemetryAsAudit(domain: unknown): boolean {
  return !isForbiddenAuditDomain(domain);
}

export function validateFinancialAuditEvent(value: unknown): value is FinancialAuditEvent {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const e = value as Record<string, unknown>;

  if (e["domain"] !== "FINANCIAL") {
    return false;
  }

  if (!isNonEmptyString(e["event_id"])) {
    return false;
  }

  if (!isNonEmptyString(e["workspace_id"])) {
    return false;
  }

  if (!isIsoInstant(e["recorded_at"])) {
    return false;
  }

  if (!validateActor(e["actor"])) {
    return false;
  }

  if (!validateChannel(e["channel"])) {
    return false;
  }

  if (
    !validateActorChannelCombination((e["actor"] as Actor).type, (e["channel"] as Channel).type)
  ) {
    return false;
  }

  if (!isNonEmptyString(e["command_id"])) {
    return false;
  }

  // Material financial events require correlation (D-AUD-015 / D-ARCH-078).
  if (!isNonEmptyString(e["correlation_id"])) {
    return false;
  }

  if (e["causation_id"] !== undefined && !isNonEmptyString(e["causation_id"])) {
    return false;
  }

  if (
    !validateCommandIdentity({
      command_id: e["command_id"],
      correlation_id: e["correlation_id"],
      causation_id: e["causation_id"],
    })
  ) {
    return false;
  }

  if (!validateEventOrdinal(e["event_ordinal"])) {
    return false;
  }

  if (
    typeof e["action_family"] !== "string" ||
    !auditActionFamilies.includes(e["action_family"] as AuditActionFamily)
  ) {
    return false;
  }

  if (!isNonEmptyString(e["action"])) {
    return false;
  }

  if (!validateSubjectReference(e["subject"])) {
    return false;
  }

  if (e["before_after"] !== undefined && !validateBeforeAfterSnapshot(e["before_after"])) {
    return false;
  }

  if (e["rule_version"] !== undefined && !validateRuleVersion(e["rule_version"])) {
    return false;
  }

  if (e["evidence_links"] !== undefined) {
    if (!Array.isArray(e["evidence_links"])) {
      return false;
    }
    if (!e["evidence_links"].every(validateTypedEvidenceLink)) {
      return false;
    }
  }

  if (e["reason"] !== undefined && typeof e["reason"] !== "string") {
    return false;
  }

  if (typeof e["is_material_confirmation"] !== "boolean") {
    return false;
  }

  if (typeof e["is_derived"] !== "boolean") {
    return false;
  }

  // Derived consequences require causation_id (D-AUD-008, D-AUD-014).
  if (e["is_derived"] === true && !isNonEmptyString(e["causation_id"])) {
    return false;
  }

  if (
    typeof e["outcome"] !== "string" ||
    !financialAuditOutcomes.includes(e["outcome"] as FinancialAuditOutcome)
  ) {
    return false;
  }

  if (e["metadata"] !== undefined) {
    if (!isJsonValue(e["metadata"]) || Array.isArray(e["metadata"]) || e["metadata"] === null) {
      return false;
    }
    if (typeof e["metadata"] !== "object") {
      return false;
    }
  }

  const actor = e["actor"] as Actor;

  // AI cannot be modeled as human material confirmer (D-AUD-004).
  if (!invariantAiNotHumanConfirmation(actor, e["is_material_confirmation"] === true)) {
    return false;
  }

  // External sources are not human users (D-AUD-081) — confirmation remains non-HUMAN-typed.
  if (e["is_material_confirmation"] === true && actor.type === "AI") {
    return false;
  }

  return true;
}

export function validateSecurityAuditEvent(value: unknown): value is SecurityAuditEvent {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const e = value as Record<string, unknown>;

  if (e["domain"] !== "SECURITY") {
    return false;
  }

  // Hard separation: financial snapshot fields must not appear on security events.
  if ("before_after" in e && e["before_after"] !== undefined) {
    return false;
  }
  if ("action_family" in e && e["action_family"] !== undefined) {
    return false;
  }
  if ("is_material_confirmation" in e && e["is_material_confirmation"] !== undefined) {
    return false;
  }
  if ("event_ordinal" in e && e["event_ordinal"] !== undefined) {
    return false;
  }

  if (!isNonEmptyString(e["event_id"])) {
    return false;
  }

  if (e["workspace_id"] !== undefined && !isNonEmptyString(e["workspace_id"])) {
    return false;
  }

  if (!isIsoInstant(e["recorded_at"])) {
    return false;
  }

  if (!validateActor(e["actor"])) {
    return false;
  }

  if (!validateChannel(e["channel"])) {
    return false;
  }

  if (
    !validateActorChannelCombination((e["actor"] as Actor).type, (e["channel"] as Channel).type)
  ) {
    return false;
  }

  if (e["command_id"] !== undefined && !isNonEmptyString(e["command_id"])) {
    return false;
  }

  if (!isNonEmptyString(e["correlation_id"])) {
    return false;
  }

  if (e["causation_id"] !== undefined && !isNonEmptyString(e["causation_id"])) {
    return false;
  }

  if (!isNonEmptyString(e["action"])) {
    return false;
  }

  if (e["subject"] !== undefined && !validateSubjectReference(e["subject"])) {
    return false;
  }

  if (e["reason"] !== undefined && typeof e["reason"] !== "string") {
    return false;
  }

  const outcomes = ["RECORDED", "DENIED", "ALERT"] as const;
  if (
    typeof e["outcome"] !== "string" ||
    !outcomes.includes(e["outcome"] as (typeof outcomes)[number])
  ) {
    return false;
  }

  if (e["metadata"] !== undefined) {
    if (!isJsonValue(e["metadata"]) || Array.isArray(e["metadata"]) || e["metadata"] === null) {
      return false;
    }
  }

  return true;
}

/**
 * Discriminates Financial vs Security; never accepts telemetry domains.
 */
export function validateMaterialAuditEvent(value: unknown): value is MaterialAuditEvent {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const domain = (value as Record<string, unknown>)["domain"];
  if (!rejectTelemetryAsAudit(domain)) {
    return false;
  }

  if (domain === "FINANCIAL") {
    return validateFinancialAuditEvent(value);
  }

  if (domain === "SECURITY") {
    return validateSecurityAuditEvent(value);
  }

  return false;
}
