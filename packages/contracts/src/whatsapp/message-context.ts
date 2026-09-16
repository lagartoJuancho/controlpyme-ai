/**
 * WhatsApp message context contracts (CPY-BASE-10).
 * Forwarded and replied message context is NOT financial authority.
 * EP-14-027 M8; D-PLAN-024.
 */

/**
 * Context for a replied-to message (when user replies to a previous message).
 * This context is informational only and is NOT financial authority.
 *
 * IMPORTANT: Forwarded/replied context does NOT grant authority.
 * - A user forwarding someone else's invoice does not make it their invoice.
 * - A user replying to a prior message does not inherit that message's authority.
 * - Context may be useful for conversation threading and AI interpretation,
 *   but financial operations must always verify current sender identity and permissions.
 */
export interface WhatsAppReplyContext {
  /**
   * External message ID of the message being replied to.
   * From Meta Cloud API: context.message.id
   */
  readonly repliedToMessageId: string;

  /**
   * Whether this reply context is to a message from this same sender
   * or from another participant. Not populated in #78 (requires identity mapping).
   */
  readonly repliedToSameSender?: boolean;
}

/**
 * Context for a forwarded message (when user forwards a message).
 * This context is informational only and is NOT financial authority.
 *
 * IMPORTANT: A forwarded message does NOT grant the forwarder authority
 * over the original content. Forwarded invoices, receipts, or financial
 * documents must be validated against the current sender's permissions
 * and workspace, not inherited from the forwarded context.
 */
export interface WhatsAppForwardContext {
  /**
   * Whether this message was forwarded.
   * From Meta Cloud API: forwarded field or similar indicator.
   */
  readonly isForwarded: boolean;

  /**
   * Number of times this message was forwarded (if available from provider).
   * Meta Cloud API may provide frequently_forwarded flag.
   */
  readonly forwardedCount?: number;
}

/**
 * Combined context for a WhatsApp message.
 * All context fields are informational and NOT financial authority.
 */
export interface WhatsAppMessageContext {
  /**
   * Reply context if this message is a reply to another message.
   */
  readonly reply?: WhatsAppReplyContext;

  /**
   * Forward context if this message was forwarded.
   */
  readonly forward?: WhatsAppForwardContext;
}

/**
 * Validates that message context does not contain obviously malformed data.
 * Fail-closed: reject malformed context rather than silently accepting it.
 */
export function assertValidMessageContext(context: WhatsAppMessageContext | undefined): void {
  if (!context) {
    return;
  }

  if (context.reply) {
    if (!context.reply.repliedToMessageId || typeof context.reply.repliedToMessageId !== "string") {
      throw new Error("repliedToMessageId must be a non-empty string");
    }
  }

  if (context.forward) {
    if (typeof context.forward.isForwarded !== "boolean") {
      throw new Error("isForwarded must be a boolean");
    }
    if (
      context.forward.forwardedCount !== undefined &&
      (typeof context.forward.forwardedCount !== "number" || context.forward.forwardedCount < 0)
    ) {
      throw new Error("forwardedCount must be a non-negative number");
    }
  }
}
