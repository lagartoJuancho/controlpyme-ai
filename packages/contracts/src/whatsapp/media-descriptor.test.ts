import { describe, expect, it } from "vitest";
import {
  WhatsAppMediaType,
  assertValidMediaDescriptor,
  isWhatsAppSupportedMimeType,
  inferMediaTypeFromMime,
  type WhatsAppMediaDescriptor,
} from "./media-descriptor.js";

describe("WhatsApp media descriptors (CPY-BASE-10 D-WA-063)", () => {
  it("defines supported media types per D-PLAN-024", () => {
    expect(WhatsAppMediaType.PDF).toBe("pdf");
    expect(WhatsAppMediaType.JPEG).toBe("jpeg");
    expect(WhatsAppMediaType.PNG).toBe("png");
    expect(WhatsAppMediaType.AUDIO).toBe("audio");
    // CSV/XLSX are Web-only, not supported in WhatsApp channel
  });

  it("accepts valid PDF descriptor", () => {
    const descriptor: WhatsAppMediaDescriptor = {
      mediaType: WhatsAppMediaType.PDF,
      providerMediaId: "media_abc123",
      mimeType: "application/pdf",
      sizeBytes: 102400,
      filename: "invoice.pdf",
    };

    expect(() => assertValidMediaDescriptor(descriptor)).not.toThrow();
  });

  it("accepts valid JPEG descriptor", () => {
    const descriptor: WhatsAppMediaDescriptor = {
      mediaType: WhatsAppMediaType.JPEG,
      providerMediaId: "media_def456",
      mimeType: "image/jpeg",
      sizeBytes: 51200,
    };

    expect(() => assertValidMediaDescriptor(descriptor)).not.toThrow();
  });

  it("accepts valid PNG descriptor", () => {
    const descriptor: WhatsAppMediaDescriptor = {
      mediaType: WhatsAppMediaType.PNG,
      providerMediaId: "media_ghi789",
      mimeType: "image/png",
    };

    expect(() => assertValidMediaDescriptor(descriptor)).not.toThrow();
  });

  it("accepts valid audio descriptor", () => {
    const descriptor: WhatsAppMediaDescriptor = {
      mediaType: WhatsAppMediaType.AUDIO,
      providerMediaId: "media_jkl012",
      mimeType: "audio/ogg",
      sizeBytes: 20480,
    };

    expect(() => assertValidMediaDescriptor(descriptor)).not.toThrow();
  });

  it("rejects invalid mediaType", () => {
    const descriptor = {
      mediaType: "csv", // Not supported in WhatsApp
      providerMediaId: "media_abc123",
      mimeType: "text/csv",
    } as unknown as WhatsAppMediaDescriptor;

    expect(() => assertValidMediaDescriptor(descriptor)).toThrow(/invalid mediaType/i);
  });

  it("rejects empty providerMediaId", () => {
    const descriptor: WhatsAppMediaDescriptor = {
      mediaType: WhatsAppMediaType.PDF,
      providerMediaId: "",
      mimeType: "application/pdf",
    };

    expect(() => assertValidMediaDescriptor(descriptor)).toThrow(/providerMediaId/i);
  });

  it("rejects empty mimeType", () => {
    const descriptor: WhatsAppMediaDescriptor = {
      mediaType: WhatsAppMediaType.PDF,
      providerMediaId: "media_abc123",
      mimeType: "",
    };

    expect(() => assertValidMediaDescriptor(descriptor)).toThrow(/mimeType/i);
  });

  it("rejects negative sizeBytes", () => {
    const descriptor: WhatsAppMediaDescriptor = {
      mediaType: WhatsAppMediaType.PDF,
      providerMediaId: "media_abc123",
      mimeType: "application/pdf",
      sizeBytes: -1,
    };

    expect(() => assertValidMediaDescriptor(descriptor)).toThrow(/sizeBytes/i);
  });

  it("accepts descriptor with SHA256 hash", () => {
    const descriptor: WhatsAppMediaDescriptor = {
      mediaType: WhatsAppMediaType.PDF,
      providerMediaId: "media_abc123",
      mimeType: "application/pdf",
      sha256: "abc123def456...",
    };

    expect(() => assertValidMediaDescriptor(descriptor)).not.toThrow();
  });
});

describe("MIME type validation (CPY-BASE-10 D-WA-068)", () => {
  it("recognizes supported PDF MIME type", () => {
    expect(isWhatsAppSupportedMimeType("application/pdf")).toBe(true);
  });

  it("recognizes supported JPEG MIME types", () => {
    expect(isWhatsAppSupportedMimeType("image/jpeg")).toBe(true);
    expect(isWhatsAppSupportedMimeType("image/jpg")).toBe(true);
  });

  it("recognizes supported PNG MIME type", () => {
    expect(isWhatsAppSupportedMimeType("image/png")).toBe(true);
  });

  it("recognizes supported audio MIME types", () => {
    expect(isWhatsAppSupportedMimeType("audio/mpeg")).toBe(true);
    expect(isWhatsAppSupportedMimeType("audio/mp3")).toBe(true);
    expect(isWhatsAppSupportedMimeType("audio/ogg")).toBe(true);
    expect(isWhatsAppSupportedMimeType("audio/opus")).toBe(true);
    expect(isWhatsAppSupportedMimeType("audio/wav")).toBe(true);
    expect(isWhatsAppSupportedMimeType("audio/aac")).toBe(true);
  });

  it("rejects unsupported MIME types", () => {
    expect(isWhatsAppSupportedMimeType("text/csv")).toBe(false);
    expect(isWhatsAppSupportedMimeType("application/vnd.ms-excel")).toBe(false);
    expect(isWhatsAppSupportedMimeType("video/mp4")).toBe(false);
  });

  it("handles case-insensitive MIME type checks", () => {
    expect(isWhatsAppSupportedMimeType("IMAGE/JPEG")).toBe(true);
    expect(isWhatsAppSupportedMimeType("Application/PDF")).toBe(true);
  });
});

describe("Media type inference (CPY-BASE-10)", () => {
  it("infers PDF from MIME type", () => {
    expect(inferMediaTypeFromMime("application/pdf")).toBe(WhatsAppMediaType.PDF);
  });

  it("infers JPEG from MIME type", () => {
    expect(inferMediaTypeFromMime("image/jpeg")).toBe(WhatsAppMediaType.JPEG);
    expect(inferMediaTypeFromMime("image/jpg")).toBe(WhatsAppMediaType.JPEG);
  });

  it("infers PNG from MIME type", () => {
    expect(inferMediaTypeFromMime("image/png")).toBe(WhatsAppMediaType.PNG);
  });

  it("infers AUDIO from MIME type", () => {
    expect(inferMediaTypeFromMime("audio/mpeg")).toBe(WhatsAppMediaType.AUDIO);
    expect(inferMediaTypeFromMime("audio/ogg")).toBe(WhatsAppMediaType.AUDIO);
  });

  it("returns undefined for unsupported MIME types", () => {
    expect(inferMediaTypeFromMime("text/csv")).toBeUndefined();
    expect(inferMediaTypeFromMime("video/mp4")).toBeUndefined();
  });
});
