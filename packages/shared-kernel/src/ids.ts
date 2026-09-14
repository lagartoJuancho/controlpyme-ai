/**
 * Material / correlation ID helpers (D-ARCH-040).
 * IDs identify rows and messages; they are never authorization.
 */
import * as nodeCrypto from "node:crypto";

type NodeCryptoWithUuidV7 = typeof nodeCrypto & {
  randomUUIDv7?: (options?: { disableEntropyCache?: boolean }) => string;
};

/**
 * Safe linear-time UUIDv7 validator (avoids CodeQL ReDoS warnings).
 * Format: xxxxxxxx-xxxx-7xxx-[89ab]xxx-xxxxxxxxxxxx (case-insensitive hex).
 */
function isHexChar(c: string): boolean {
  return (c >= "0" && c <= "9") || (c >= "a" && c <= "f") || (c >= "A" && c <= "F");
}

function isUuidV7Format(value: string): boolean {
  if (value.length !== 36) return false;
  for (let i = 0; i < 36; i++) {
    const c = value[i];
    if (c === undefined) return false;
    if (i === 8 || i === 13 || i === 18 || i === 23) {
      if (c !== "-") return false;
    } else if (i === 14) {
      if (c !== "7") return false;
    } else if (i === 19) {
      const lower = c.toLowerCase();
      if (lower !== "8" && lower !== "9" && lower !== "a" && lower !== "b") return false;
    } else {
      if (!isHexChar(c)) return false;
    }
  }
  return true;
}

function formatUuidBytes(bytes: Uint8Array): string {
  const hex = Buffer.from(bytes).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * RFC 9562 UUIDv7 when Node's native `crypto.randomUUIDv7` is unavailable
 * (added in Node.js 24.16; CI may still run earlier 24.x minors).
 */
function randomUuidV7Fallback(): string {
  const bytes = new Uint8Array(16);
  nodeCrypto.randomFillSync(bytes);

  const now = Date.now();
  // 48-bit big-endian Unix timestamp in milliseconds.
  bytes[0] = (now / 2 ** 40) & 0xff;
  bytes[1] = (now / 2 ** 32) & 0xff;
  bytes[2] = (now / 2 ** 24) & 0xff;
  bytes[3] = (now / 2 ** 16) & 0xff;
  bytes[4] = (now / 2 ** 8) & 0xff;
  bytes[5] = now & 0xff;

  // version (4 bits) = 0111
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  // variant (2 bits) = 10
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  return formatUuidBytes(bytes);
}

function randomUuidV7(): string {
  const generate = (nodeCrypto as NodeCryptoWithUuidV7).randomUUIDv7;
  if (typeof generate === "function") {
    return generate.call(nodeCrypto);
  }
  return randomUuidV7Fallback();
}

/** Generate a UUIDv7 for material entities, correlation, or command IDs. */
export function newMaterialId(): string {
  return randomUuidV7();
}

/** True when the string is a UUIDv7 (version nibble = 7). */
export function isUuidV7(value: string): boolean {
  return isUuidV7Format(value);
}

/**
 * Asserts UUIDv7 shape. Does not authorize access (D-ARCH-040: ID ≠ authorization).
 */
export function assertUuidV7(value: string): string {
  if (!isUuidV7(value)) {
    throw new Error(`Expected UUIDv7, received: ${value}`);
  }
  return value;
}
