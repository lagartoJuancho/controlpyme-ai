/**
 * Financial Audit — Actor contracts.
 * EP-14-006, D-ARCH-077.
 *
 * Preserves historic actor identity and type for auditability.
 * AI proposals and human confirmations must remain distinguishable.
 */

export const actorTypes = ["USER", "SYSTEM", "AI", "EXTERNAL_API", "BACKGROUND_JOB"] as const;

export type ActorType = (typeof actorTypes)[number];

export interface Actor {
  readonly type: ActorType;
  readonly id: string;
  readonly snapshot?: ActorSnapshot;
}

export interface ActorSnapshot {
  readonly email?: string;
  readonly display_name?: string;
  readonly role?: string;
  readonly ai_model?: string;
  readonly external_system?: string;
}

export function validateActor(actor: unknown): actor is Actor {
  if (typeof actor !== "object" || actor === null) {
    return false;
  }

  const a = actor as Record<string, unknown>;

  if (typeof a["type"] !== "string" || !actorTypes.includes(a["type"] as ActorType)) {
    return false;
  }

  if (typeof a["id"] !== "string" || a["id"].length === 0) {
    return false;
  }

  if (a["snapshot"] !== undefined) {
    if (typeof a["snapshot"] !== "object" || a["snapshot"] === null) {
      return false;
    }

    const snapshot = a["snapshot"] as Record<string, unknown>;
    if (snapshot["email"] !== undefined && typeof snapshot["email"] !== "string") {
      return false;
    }
    if (snapshot["display_name"] !== undefined && typeof snapshot["display_name"] !== "string") {
      return false;
    }
    if (snapshot["role"] !== undefined && typeof snapshot["role"] !== "string") {
      return false;
    }
    if (snapshot["ai_model"] !== undefined && typeof snapshot["ai_model"] !== "string") {
      return false;
    }
    if (
      snapshot["external_system"] !== undefined &&
      typeof snapshot["external_system"] !== "string"
    ) {
      return false;
    }
  }

  return true;
}

export function invariantAiNotHumanConfirmation(actor: Actor, isConfirmation: boolean): boolean {
  if (isConfirmation && actor.type === "AI") {
    return false;
  }
  return true;
}
