/**
 * Material / correlation ID helpers (D-ARCH-040).
 * IDs identify rows and messages; they are never authorization.
 */
import * as nodeCrypto from "node:crypto";

type NodeCryptoWithUuidV7 = typeof nodeCrypto & {
  randomUUIDv7: () => string;
};

const UUID_V7_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function randomUuidV7(): string {
  // Node 24+ provides randomUUIDv7; @types/node 24.x may lag the runtime API.
  const generate = (nodeCrypto as NodeCryptoWithUuidV7).randomUUIDv7;
  if (typeof generate !== "function") {
    throw new Error("crypto.randomUUIDv7 requires Node.js 24+");
  }
  return generate();
}

/** Generate a UUIDv7 for material entities, correlation, or command IDs. */
export function newMaterialId(): string {
  return randomUuidV7();
}

/** True when the string is a UUIDv7 (version nibble = 7). */
export function isUuidV7(value: string): boolean {
  return UUID_V7_RE.test(value);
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
