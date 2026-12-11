import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hashLinkCode } from "./messaging-store.js";

const migration = readFileSync(
  new URL("../migrations/0024_messaging_telegram.sql", import.meta.url),
  "utf8",
);

describe("telegram messaging migration", () => {
  it("forces RLS, accepts telegram receipts and resolves a sender before the workspace", () => {
    for (const table of [
      '"documents"."messaging_identity"',
      '"documents"."messaging_link_code"',
      '"documents"."messaging_inbox"',
    ]) {
      expect(migration).toContain(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(migration).toContain('DROP CONSTRAINT "document_channel_web"');
    expect(migration).toContain("'web', 'telegram'");
    expect(migration).toContain("documents.consume_telegram_link_code");
    expect(migration).toContain("documents.resolve_telegram_sender");
    expect(migration).toContain("code.expires_at > now()");
    expect(migration).toContain(
      "membership.role::text IN ('ADMIN', 'OPERATOR', 'OWNER', 'SELLER')",
    );
    expect(migration).not.toContain("'ACCOUNTANT'");
    expect(migration).toContain("FOR UPDATE");
    expect(migration).toContain("ON CONFLICT (channel, external_update_id) DO NOTHING");
    expect(migration).not.toContain("bot");
  });

  it("hashes the link code and ignores spacing and case", () => {
    expect(hashLinkCode(" abcd2345 ")).toBe(hashLinkCode("ABCD2345"));
    expect(hashLinkCode("ABCD2345")).toMatch(/^[a-f0-9]{64}$/);
  });
});
