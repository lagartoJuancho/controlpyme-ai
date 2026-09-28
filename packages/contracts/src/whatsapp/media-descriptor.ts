/**
 * WhatsApp media descriptor contracts (CPY-BASE-10).
 * Media descriptors capture provider media references WITHOUT downloading.
 * EP-14-027 M8; D-PLAN-024.
 */

/**
 * Supported media types for WhatsApp M8.
 * CPY-BASE-10 / D-PLAN-024: PDF, JPEG, PNG, audio.
 * CSV/XLSX remain Web-only (out of scope for WhatsApp channel).
 */
export const WhatsAppMediaType = {
  /** PDF document */
  PDF: "pdf",
  /** JPEG image */
  JPEG: "jpeg",
  /** PNG image */
  PNG: "png",
  /** Audio (e.g., voice message, audio file) */
  AUDIO: "audio",
} as const;

export type WhatsAppMediaType = (typeof WhatsAppMediaType)[keyof typeof WhatsAppMediaType];

/**
 * Media descriptor for a WhatsApp attachment.
 * This is a DESCRIPTOR only - it does not contain the media bytes.
 * Actual download and storage happens later (copy to our object storage).
 */
export interface WhatsAppMediaDescriptor {
  /**
   * Media type (pdf, jpeg, png, audio).
   */
  readonly mediaType: WhatsAppMediaType;

  /**
   * Provider media ID (Meta Cloud API: media.id).
   * This is the external reference used to download the media from the provider.
   */
  readonly providerMediaId: string;

  /**
   * MIME type as reported by provider (e.g., "application/pdf", "image/jpeg").
   */
  readonly mimeType: string;

  /**
   * File size in bytes (if available from provider).
   */
  readonly sizeBytes?: number;

  /**
   * Original filename (if available from provider).
   */
  readonly filename?: string;

  /**
   * SHA256 hash of media content (if available from provider).
   * Used for integrity verification after download.
   */
  readonly sha256?: string;
}

/**
 * Validates media descriptor structure.
 * Fail-closed: reject malformed media descriptors.
 */
export function assertValidMediaDescriptor(
  descriptor: WhatsAppMediaDescriptor,
): asserts descriptor is WhatsAppMediaDescriptor {
  if (!descriptor.mediaType || typeof descriptor.mediaType !== "string") {
    throw new Error("mediaType must be a non-empty string");
  }

  const validTypes = Object.values(WhatsAppMediaType);
  if (!validTypes.includes(descriptor.mediaType as WhatsAppMediaType)) {
    throw new Error(
      `Invalid mediaType: ${descriptor.mediaType}. Must be one of: ${validTypes.join(", ")}`,
    );
  }

  if (!descriptor.providerMediaId || typeof descriptor.providerMediaId !== "string") {
    throw new Error("providerMediaId must be a non-empty string");
  }

  if (!descriptor.mimeType || typeof descriptor.mimeType !== "string") {
    throw new Error("mimeType must be a non-empty string");
  }

  if (
    descriptor.sizeBytes !== undefined &&
    (typeof descriptor.sizeBytes !== "number" || descriptor.sizeBytes < 0)
  ) {
    throw new Error("sizeBytes must be a non-negative number");
  }

  if (descriptor.filename !== undefined && typeof descriptor.filename !== "string") {
    throw new Error("filename must be a string");
  }

  if (descriptor.sha256 !== undefined && typeof descriptor.sha256 !== "string") {
    throw new Error("sha256 must be a string");
  }
}

/**
 * Checks if a MIME type corresponds to a supported WhatsApp media type.
 * Used to validate provider-reported MIME types against our supported set.
 */
export function isWhatsAppSupportedMimeType(mimeType: string): boolean {
  const supported = [
    // PDF
    "application/pdf",
    // JPEG
    "image/jpeg",
    "image/jpg",
    // PNG
    "image/png",
    // Audio (common types)
    "audio/mpeg",
    "audio/mp3",
    "audio/ogg",
    "audio/opus",
    "audio/wav",
    "audio/aac",
    "audio/m4a",
    "audio/amr",
  ];

  return supported.includes(mimeType.toLowerCase());
}

/**
 * Infers WhatsApp media type from MIME type.
 * Returns undefined if MIME type is not supported.
 */
export function inferMediaTypeFromMime(mimeType: string): WhatsAppMediaType | undefined {
  const lower = mimeType.toLowerCase();

  if (lower === "application/pdf") {
    return WhatsAppMediaType.PDF;
  }

  if (lower === "image/jpeg" || lower === "image/jpg") {
    return WhatsAppMediaType.JPEG;
  }

  if (lower === "image/png") {
    return WhatsAppMediaType.PNG;
  }

  if (lower.startsWith("audio/")) {
    return WhatsAppMediaType.AUDIO;
  }

  return undefined;
}
