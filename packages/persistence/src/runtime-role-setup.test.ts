/**
 * Guards the runtime-role credential contract (D-ARCH-249, D-ARCH-264, D-ARCH-358).
 * The SQL must not embed a password. Outside tests the password is a SecretReference.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(new URL("../runtime-role-setup.sql", import.meta.url), "utf8");

describe("controlpyme_runtime credential contract", () => {
  it("creates the role with PASSWORD NULL and no embedded secret", () => {
    expect(sql).toMatch(/PASSWORD NULL/);
    expect(sql).not.toMatch(/PASSWORD\s+'[^']+'/i);
    expect(sql).not.toMatch(/POSTGRES_PASSWORD\s*=/);
    expect(sql).toMatch(/POSTGRES_PASSWORD_SECRET_REF/);
    expect(sql).toMatch(/NOBYPASSRLS/);
  });
});
