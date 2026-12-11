import { readFileSync } from "node:fs";
import type pg from "pg";
import { describe, expect, it } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import {
  openFinancialAccount,
  registerCompany,
  registerParty,
  updateCompanyProfile,
} from "./master-data.js";

const migration = readFileSync(
  new URL("../migrations/0008_master_data.sql", import.meta.url),
  "utf8",
);

const forcedTables = [
  '"organization"."company"',
  '"parties"."party"',
  '"parties"."customer"',
  '"parties"."seller"',
  '"treasury"."financial_account"',
] as const;

const pool = {
  connect() {
    throw new Error("should not connect");
  },
} as unknown as pg.Pool;

const identity = {
  workspaceId: "00000000-0000-4000-8000-000000000001",
  idempotencyKey: "key-1",
  commandId: "00000000-0000-4000-8000-000000000010",
  correlationId: "00000000-0000-4000-8000-000000000011",
};

describe("master data input", () => {
  it("rejects a company, party or account that breaks the documented rules before opening a transaction", async () => {
    await expect(registerCompany(pool, { ...identity, legalName: "  " })).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(
      updateCompanyProfile(pool, {
        ...identity,
        legalName: "Taller Norte SRL",
        taxId: "123",
      }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      registerParty(pool, {
        ...identity,
        partyId: "00000000-0000-4000-8000-000000000020",
        displayName: "Ada",
        customer: false,
        seller: false,
      }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      registerParty(pool, {
        ...identity,
        partyId: "00000000-0000-4000-8000-000000000020",
        displayName: "Ada",
        customer: true,
        seller: false,
        sellerUserId: "00000000-0000-4000-8000-000000000030",
      }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      openFinancialAccount(pool, {
        ...identity,
        accountId: "00000000-0000-4000-8000-000000000040",
        name: "Canje",
        kind: "canje",
        currency: "ARS",
        includedInCash: false,
        movesCash: true,
      }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      openFinancialAccount(pool, {
        ...identity,
        accountId: "00000000-0000-4000-8000-000000000041",
        name: "Caja",
        kind: "cash",
        currency: "ARS",
        includedInCash: true,
        movesCash: false,
      }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      openFinancialAccount(pool, {
        ...identity,
        accountId: "00000000-0000-4000-8000-000000000042",
        name: "Banco",
        kind: "bank",
        currency: "ars",
        includedInCash: true,
        movesCash: true,
      }),
    ).rejects.toBeInstanceOf(CommandInputError);
  });
});

describe("master data migration", () => {
  it("forces workspace RLS and keeps canje out of cash", () => {
    for (const table of forcedTables) {
      expect(migration).toContain(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`);
      expect(migration).toContain(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(migration).toContain("responsable_inscripto");
    expect(migration).toContain("= 0.21");
    expect(migration).toContain("= 'C'");
    expect(migration).toContain("supplier_vat_computable");
    expect(migration).toContain("'canje'");
    expect(migration).not.toMatch(/USING\s*\(\s*true\s*\)/i);
  });
});
