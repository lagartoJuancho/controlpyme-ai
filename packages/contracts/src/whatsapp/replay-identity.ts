/**
 * Replay identity and dedupe contracts for WhatsApp inbound (CPY-BASE-10).
 * Distinguishes technical replay (same external event) from economic dedupe
 * (same financial meaning across different technical events).
 * EP-14-027 M8; D-PLAN-024.
 */

import type { WhatsAppProviderIds } from "./provider-identity.js";

/**
 * Canonical replay identity for WhatsApp inbound events.
 * Used to detect and block technical replays of the same external provider event.
 *
 * IMPORTANT DISTINCTION:
 * - **Technical replay identity** (this contract): same external event from provider.
 *   Block at ingestion boundary. Never process the same provider event twice.
 *
 * - **Economic message identity** (separate concern): same financial meaning
 *   across different technical events (e.g., user sends identical message twice,
 *   or forwards their own message). This is financial-domain dedupe, not replay.
 *
 * Technical replay is fail-closed at webhook/ingestion.
 * Economic dedupe is a later financial-domain concern with business rules.
 */
export interface WhatsAppReplayIdentity {
  /**
   * Provider name (e.g., "meta_cloud_api").
   * Part of replay key because different providers may reuse IDs.
   */
  readonly provider: string;

  /**
   * External event ID from the provider webhook.
   * This is the primary technical replay detection key.
   * Same (provider, externalEventId) = same technical delivery = replay.
   */
  readonly externalEventId: string;
}

/**
 * Derives canonical replay identity from provider IDs.
 * This identity is used to detect technical replays of the same provider event.
 */
export function deriveReplayIdentity(
  provider: string,
  providerIds: WhatsAppProviderIds,
): WhatsAppReplayIdentity {
  return {
    provider,
    externalEventId: providerIds.externalEventId,
  };
}

/**
 * Checks if two replay identities represent the same technical event.
 * Used to detect replays at the ingestion boundary.
 */
export function isSameReplay(a: WhatsAppReplayIdentity, b: WhatsAppReplayIdentity): boolean {
  return a.provider === b.provider && a.externalEventId === b.externalEventId;
}

/**
 * Economic message identity placeholder.
 *
 * IMPORTANT: This is NOT implemented here because it requires financial-domain
 * knowledge (sender identity, message content normalization, temporal window, etc.).
 *
 * Economic dedupe is a LATER concern for the financial domain:
 * - Same user sending identical Sale twice within N minutes = business-level duplicate
 * - User forwarding their own prior message = new technical event, but same economic meaning
 * - Requires User/Membership/Workspace context + content fingerprinting
 *
 * Hard boundary for #78: NO User mapping, NO financial writes, NO economic dedupe logic.
 * This contract exists only to document the distinction.
 */
export interface EconomicMessageIdentityPlaceholder {
  /**
   * This will eventually include: normalized sender identity, content fingerprint,
   * temporal window, conversation context, etc.
   * Out of scope for #78 WhatsApp Foundation.
   */
  readonly _placeholder: "economic_dedupe_is_financial_domain";
}
