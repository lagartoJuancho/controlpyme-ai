/**
 * Public entrypoint for @controlpyme/contracts.
 * Ownership: platform. #13 establishes the package boundary only.
 * Product/financial Command DTOs and OpenAPI schemas are out of scope.
 */
export const contractsPackage = {
  name: "@controlpyme/contracts",
  ownership: "platform",
} as const;

// WhatsApp inbound contracts (CPY-BASE-10, EP-14-027, #78)
export {
  WhatsAppProvider,
  assertValidProviderIds,
  type WhatsAppProvider as WhatsAppProviderType,
  type WhatsAppProviderIds,
} from "./whatsapp/provider-identity.js";

export {
  deriveReplayIdentity,
  isSameReplay,
  type WhatsAppReplayIdentity,
  type EconomicMessageIdentityPlaceholder,
} from "./whatsapp/replay-identity.js";

export {
  assertValidMessageContext,
  type WhatsAppMessageContext,
  type WhatsAppReplyContext,
  type WhatsAppForwardContext,
} from "./whatsapp/message-context.js";

export {
  WhatsAppMediaType,
  assertValidMediaDescriptor,
  isWhatsAppSupportedMimeType,
  inferMediaTypeFromMime,
  type WhatsAppMediaType as WhatsAppMediaTypeType,
  type WhatsAppMediaDescriptor,
} from "./whatsapp/media-descriptor.js";

export {
  assertValidInboundMessage,
  type WhatsAppInboundMessage,
  type WhatsAppNormalizationResult,
} from "./whatsapp/inbound-message.js";
