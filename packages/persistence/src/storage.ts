import { createHash } from "node:crypto";
import { mkdir, open, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

/**
 * Immutable object storage (D-ARCH-093, D-ARCH-095).
 * The local disk store is the dev/test implementation. It does not call AWS.
 * A key that already exists is left untouched.
 */
export interface BlobStore {
  putImmutable(key: string, bytes: Uint8Array): Promise<"created" | "present">;
}

const KEY_PATTERN = /^[0-9a-f-]{36}\/[0-9a-f]{64}$/;

export class LocalDiskBlobStore implements BlobStore {
  constructor(private readonly root: string) {}

  async putImmutable(key: string, bytes: Uint8Array): Promise<"created" | "present"> {
    if (!KEY_PATTERN.test(key)) {
      throw new Error("storage key is not a workspace hash path");
    }
    const path = resolve(this.root, ...key.split("/"));
    if (!path.startsWith(resolve(this.root))) {
      throw new Error("storage key escapes the root");
    }
    await mkdir(dirname(path), { recursive: true });
    try {
      const handle = await open(path, "wx");
      try {
        await handle.write(bytes);
      } finally {
        await handle.close();
      }
      return "created";
    } catch (error) {
      if (!isAlreadyThere(error)) {
        throw error;
      }
      const existing = await readFile(path);
      const existingHash = createHash("sha256").update(existing).digest("hex");
      const incomingHash = createHash("sha256").update(bytes).digest("hex");
      if (existingHash !== incomingHash) {
        throw new Error("stored bytes do not match the key");
      }
      return "present";
    }
  }
}

export function storageKey(workspaceId: string, sha256: string): string {
  return `${workspaceId}/${sha256}`;
}

function isAlreadyThere(error: unknown): boolean {
  return error !== null && typeof error === "object" && "code" in error && error.code === "EEXIST";
}

export function joinForTest(root: string, key: string): string {
  return join(root, ...key.split("/"));
}
