/**
 * WhatsApp inbound message normalization contracts (CPY-BASE-10).
 * Pure normalization of provider webhook payload to canonical internal structure.
 * EP-14-027 M8; D-PLAN-024.
 *
 * Hard boundaries for #78:
 * - NO DB writes, NO Inbox persistence
 * - NO WhatsAppIdentity persistence
 * - NO User/Membership mapping
 * - NO real HTTP webhook/signature verification
 * - NO Meta credentials/config
 * - NO AI interpretation
 * - NO financial writes or queries
 */

import type { WhatsAppProviderIds } from "./provider-identity.js";
import type { WhatsAppMessageContext } from "./message-context.js";
import type { WhatsAppMediaDescriptor } from "./media-descriptor.js";

/**
 * Normalized WhatsApp inbound message content.
 * This is the canonical internal representation after provider normalization.
 */
export interface WhatsAppInboundMessage {
  /**
   * Provider-specific IDs for replay detection and tracing.
   */
  readonly providerIds: WhatsAppProviderIds;

  /**
   * Message text content (if present).
   * May be undefined for media-only messages.
   */
  readonly text?: string;

  /**
   * Media attachments (if present).
   * Empty array if no media. Never undefined.
   */
  readonly media: ReadonlyArray<WhatsAppMediaDescriptor>;

  /**
   * Message context (reply, forward) if present.
   */
  readonly context?: WhatsAppMessageContext;

  /**
   * Timestamp when provider received the message (epoch milliseconds).
   * From Meta Cloud API: timestamp field (epoch seconds, converted to ms).
   */
  readonly receivedAtMs: number;
}

/**
 * Validates normalized inbound message structure.
 * Fail-closed: reject malformed messages at normalization boundary.
 */
export function assertValidInboundMessage(
  message: WhatsAppInboundMessage,
): asserts message is WhatsAppInboundMessage {
  if (!message.providerIds) {
    throw new Error("providerIds is required");
  }

  if (
    message.text !== undefined &&
    (typeof message.text !== "string" || message.text.length === 0)
  ) {
    throw new Error("text must be a non-empty string if present");
  }

  if (!Array.isArray(message.media)) {
    throw new Error("media must be an array");
  }

  if (!message.text && message.media.length === 0) {
    throw new Error("message must have either text or media content");
  }

  if (typeof message.receivedAtMs !== "number" || message.receivedAtMs <= 0) {
    throw new Error("receivedAtMs must be a positive number");
  }

  const now = Date.now();
  const maxFutureSkewMs = 5 * 60 * 1000; // 5 minutes
  if (message.receivedAtMs > now + maxFutureSkewMs) {
    throw new Error("receivedAtMs is too far in the future");
  }
}

/**
 * Result of inbound message normalization.
 * Either a successfully normalized message or a normalization failure.
 */
export type WhatsAppNormalizationResult =
  | {
      readonly success: true;
      readonly message: WhatsAppInboundMessage;
    }
  | {
      readonly success: false;
      readonly error: string;
      readonly providerPayload?: unknown;
    };
