import { describe, expect, it } from "vitest";
import { withRunningBalance } from "./activity-lists.js";

describe("withRunningBalance", () => {
  it("keeps earlier movements in the balance and hides them from the window", () => {
    const rows = withRunningBalance(
      [
        movement("b", "2026-02-02", "in", "300"),
        movement("a", "2026-02-01", "in", "1000"),
        movement("c", "2026-02-03", "out", "50"),
      ],
      { from: "2026-02-02", to: "2026-02-02" },
    );
    expect(rows).toEqual([expect.objectContaining({ movementId: "b", balanceMinor: "1300" })]);
  });

  it("uses one running total for the supplied scope", () => {
    const rows = withRunningBalance(
      [movement("a", "2026-01-01", "in", "10"), movement("b", "2026-01-01", "out", "4")],
      { from: null, to: null },
    );
    expect(rows.map((row) => row.movementId)).toEqual(["b", "a"]);
    expect(rows.map((row) => row.balanceMinor)).toEqual(["-4", "6"]);
  });

  it("orders outs before ins on the same timestamp and keeps the final balance", () => {
    const rows = withRunningBalance(
      [
        movement("in", "2026-03-01", "in", "100", "2026-03-01T12:00:00.000Z"),
        movement("out", "2026-03-01", "out", "40", "2026-03-01T12:00:00.000Z"),
      ],
      { from: null, to: null },
    );
    expect(rows.map((row) => row.movementId)).toEqual(["out", "in"]);
    expect(rows.map((row) => row.balanceMinor)).toEqual(["-40", "60"]);
  });
});

function movement(
  movementId: string,
  movementDate: string,
  direction: "in" | "out",
  amountMinor: string,
  createdAt = `${movementDate}T00:00:00.000Z`,
) {
  return {
    movementId,
    movementDate,
    createdAt,
    kind: "opening" as const,
    description: "Saldo",
    counterparty: "",
    accountId: "11111111-1111-4111-8111-111111111111",
    accountName: "Caja",
    direction,
    amountMinor,
  };
}
