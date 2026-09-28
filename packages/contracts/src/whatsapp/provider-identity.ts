/**
 * WhatsApp provider identity contracts (CPY-BASE-10).
 * Provider identity is technical/operational, not financial authority.
 * EP-14-027 M8; D-PLAN-024 allows foundation ahead of financial operations.
 */

/**
 * WhatsApp provider enum.
 * CPY-BASE-10 fixes Meta WhatsApp Cloud API as the M8 provider.
 */
export const WhatsAppProvider = {
  /** Meta WhatsApp Cloud API - canonical M8 provider per D-PLAN-024 */
  META_CLOUD_API: "meta_cloud_api",
} as const;

export type WhatsAppProvider = (typeof WhatsAppProvider)[keyof typeof WhatsAppProvider];

/**
 * External provider-specific identifiers for a WhatsApp message/event.
 * These IDs come from the provider and are used for technical replay detection.
 * They are NOT financial authority.
 */
export interface WhatsAppProviderIds {
  /**
   * Provider webhook event ID (Meta: message.id from webhook payload).
   * Used for technical replay/duplicate detection at ingestion boundary.
   * Same external event ID = same technical delivery; block replay.
   */
  readonly externalEventId: string;

  /**
   * Provider message ID if distinct from event ID.
   * For Meta Cloud API, this is typically the same as externalEventId for messages.
   * Kept separate to support providers where event delivery != message identity.
   */
  readonly externalMessageId: string;

  /**
   * Provider conversation/chat ID (Meta: from field - sender phone number ID).
   * Not used for replay detection but may be needed for context/threading.
   */
  readonly externalConversationId: string;
}

/**
 * Asserts that provider IDs are non-empty strings.
 * Fail-closed: malformed provider identity must not be accepted.
 */
export function assertValidProviderIds(
  ids: WhatsAppProviderIds,
): asserts ids is WhatsAppProviderIds {
  if (!ids.externalEventId || typeof ids.externalEventId !== "string") {
    throw new Error("externalEventId must be a non-empty string");
  }
  if (!ids.externalMessageId || typeof ids.externalMessageId !== "string") {
    throw new Error("externalMessageId must be a non-empty string");
  }
  if (!ids.externalConversationId || typeof ids.externalConversationId !== "string") {
    throw new Error("externalConversationId must be a non-empty string");
  }
}
