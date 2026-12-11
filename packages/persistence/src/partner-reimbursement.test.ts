import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import {
  PartnerReimbursementError,
  readPartnerDebts,
  recordPartnerReimbursement,
  type PartnerReimbursementRecording,
} from "./treasury-position.js";

const harness = vi.hoisted(() => ({
  client: null as {
    query: (
      text: string,
      values?: readonly unknown[],
    ) => Promise<{ rowCount: number | null; rows: unknown[] }>;
  } | null,
  queries: [] as { text: string; values?: readonly unknown[] }[],
}));

vi.mock("./tenant-db-context.js", () => ({
  withTenantDbContext: async (
    _pool: unknown,
    _options: unknown,
    fn: (client: NonNullable<(typeof harness)["client"]>) => Promise<unknown>,
  ) => {
    if (harness.client === null) {
      throw new Error("missing scripted client");
    }
    return fn(harness.client);
  },
}));

const migration = readFileSync(
  new URL("../migrations/0027_partner_paid_expenses_reimbursements.sql", import.meta.url),
  "utf8",
);
const pool = {} as pg.Pool;
const workspaceId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000002";
const accountId = "00000000-0000-4000-8000-000000000060";
const partnerPartyId = "00000000-0000-4000-8000-000000000072";

const cash = {
  match: "treasury.financial_account",
  rows: [
    {
      kind: "cash",
      currency: "ARS",
      moves_cash: true,
      included_in_cash: true,
      status: "active",
    },
  ],
};

const tail = [
  { match: "audit.command_audit_event" },
  { match: "system.outbox_message" },
  { match: "UPDATE system.idempotency_record" },
];

/** The partner is active, owes `outstanding` minor units, and the reimbursement is valid. */
function owes(outstanding: string) {
  return [
    { match: "INSERT INTO system.idempotency_record" },
    { match: "access.membership" },
    { match: "FOR UPDATE OF partner", rows: [{ display_name: "Socio Norte" }] },
    cash,
    { match: "AS outstanding", rows: [{ outstanding }] },
  ];
}

function scripted(steps: { match: string; rowCount?: number | null; rows?: unknown[] }[]) {
  let index = 0;
  harness.queries = [];
  harness.client = {
    query: async (text: string, values?: readonly unknown[]) => {
      harness.queries.push({ text, values });
      const step = steps[index];
      index += 1;
      if (step === undefined || !text.includes(step.match)) {
        throw new Error(`unexpected SQL: ${text}`);
      }
      return { rowCount: step.rowCount === undefined ? 1 : step.rowCount, rows: step.rows ?? [] };
    },
  };
}

function reimbursement(
  overrides: Partial<PartnerReimbursementRecording> = {},
): PartnerReimbursementRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "reimburse-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    reimbursementId: "00000000-0000-4000-8000-000000000090",
    partnerPartyId,
    financialAccountId: accountId,
    amountMinor: "20000",
    reimbursedOn: "2026-12-10",
    currency: "ARS",
    note: "Reembolso de la prensa",
    ...overrides,
  };
}

describe("partner reimbursement", () => {
  beforeEach(() => {
    harness.client = null;
    harness.queries = [];
  });

  it("writes one outgoing cash movement and lowers the debt, with no expense and no payable", async () => {
    scripted([
      ...owes("48400"),
      { match: "INSERT INTO treasury.partner_reimbursement" },
      {
        match: "INSERT INTO treasury.cash_position_movement",
      },
      ...tail,
    ]);
    const recorded = await recordPartnerReimbursement(pool, reimbursement());
    expect(recorded.result).toMatchObject({
      amountMinor: "20000",
      currency: "ARS",
      outstandingAfterMinor: "28400",
      cashMoved: true,
      expenseGenerated: false,
      payableCreated: false,
    });
    const movement = harness.queries.find((item) =>
      item.text.includes("INSERT INTO treasury.cash_position_movement"),
    );
    expect(movement?.values).toContain("out");
    expect(movement?.values).toContain("00000000-0000-4000-8000-000000000090");
    expect(harness.queries.some((item) => item.text.includes("INSERT INTO expenses."))).toBe(false);
  });

  it("refuses an amount above the outstanding debt before writing", async () => {
    scripted(owes("48400"));
    await expect(
      recordPartnerReimbursement(pool, reimbursement({ amountMinor: "48401" })),
    ).rejects.toThrow("El reembolso supera el saldo pendiente con el socio");
    expect(harness.queries.some((item) => item.text.includes("INSERT INTO treasury."))).toBe(false);
  });

  it("refuses a reimbursement when nothing is owed", async () => {
    scripted(owes("0"));
    await expect(recordPartnerReimbursement(pool, reimbursement())).rejects.toBeInstanceOf(
      PartnerReimbursementError,
    );
  });

  it("refuses a partner who is not active before reading the account", async () => {
    scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "access.membership" },
      { match: "FOR UPDATE OF partner", rowCount: 0, rows: [] },
    ]);
    await expect(recordPartnerReimbursement(pool, reimbursement())).rejects.toBeInstanceOf(
      PartnerReimbursementError,
    );
  });

  it("refuses a foreign currency before any query", async () => {
    await expect(
      recordPartnerReimbursement(pool, reimbursement({ currency: "USD" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });

  it("refuses a non-positive amount before any query", async () => {
    await expect(
      recordPartnerReimbursement(pool, reimbursement({ amountMinor: "0" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });

  it("reads the debt per partner: advanced less reimbursed, and the total", async () => {
    scripted([
      {
        match: "FROM parties.partner AS partner",
        rows: [
          {
            partner_party_id: partnerPartyId,
            partner_name: "Socio Norte",
            advanced_minor: "48400",
            reimbursed_minor: "20000",
          },
          {
            partner_party_id: "00000000-0000-4000-8000-000000000073",
            partner_name: "Socio Sur",
            advanced_minor: "10000",
            reimbursed_minor: "10000",
          },
        ],
      },
    ]);
    const summary = await readPartnerDebts(pool, workspaceId);
    expect(summary).toEqual({
      partners: [
        {
          partnerPartyId,
          partnerName: "Socio Norte",
          advancedMinor: "48400",
          reimbursedMinor: "20000",
          outstandingMinor: "28400",
        },
        {
          partnerPartyId: "00000000-0000-4000-8000-000000000073",
          partnerName: "Socio Sur",
          advancedMinor: "10000",
          reimbursedMinor: "10000",
          outstandingMinor: "0",
        },
      ],
      totalOutstandingMinor: "28400",
    });
  });
});

describe("partner-paid expense migration 0027", () => {
  it("creates the reimbursement table idempotently with forced workspace RLS", () => {
    expect(migration).toMatch(/CREATE TABLE IF NOT EXISTS "treasury"\."partner_reimbursement"/);
    expect(migration).toContain(
      'ALTER TABLE "treasury"."partner_reimbursement" ENABLE ROW LEVEL SECURITY;',
    );
    expect(migration).toContain(
      'ALTER TABLE "treasury"."partner_reimbursement" FORCE ROW LEVEL SECURITY;',
    );
    expect(migration).toContain('CREATE POLICY "partner_reimbursement_workspace"');
    expect(migration).toContain("'ARS'");
  });

  it("keeps the partner foreign keys tenant-safe and the payment state exclusive", () => {
    expect(migration).toContain(
      'FOREIGN KEY ("workspace_id","partner_party_id") REFERENCES "parties"."partner"("workspace_id","party_id")',
    );
    expect(migration).toContain(
      'FOREIGN KEY ("workspace_id","financial_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id")',
    );
    expect(migration).toContain(
      'FOREIGN KEY ("workspace_id","paid_by_partner_id") REFERENCES "parties"."partner"("workspace_id","party_id")',
    );
    expect(migration).toContain('"expense_payment_state"');
    expect(migration).toContain("'paid_by_partner'");
  });

  it("blocks a payable or a cash allocation for a partner-paid expense in the database", () => {
    expect(migration).toContain("expenses.reject_partner_paid_payable()");
    expect(migration).toContain("reconciliation.reject_partner_paid_allocation()");
    expect(migration).toContain('BEFORE INSERT ON "expenses"."payable"');
    expect(migration).toContain('BEFORE INSERT ON "reconciliation"."payment_expense_allocation"');
  });

  it("is re-runnable and never drops tables, columns, or indexes", () => {
    expect(migration).not.toMatch(/DROP TABLE|DROP COLUMN|DROP INDEX/);
    expect(migration).toMatch(/ADD COLUMN IF NOT EXISTS "paid_by_partner_id"/);
    expect(migration).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS "cash_position_reimbursement_uq"/);
  });
});
