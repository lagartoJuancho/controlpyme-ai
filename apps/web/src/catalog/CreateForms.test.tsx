// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { CashPosition } from "./CashPosition.js";
import { PartyLists } from "./PartyLists.js";
import type { CashView, PartyView } from "./types.js";
import type { WriteSession } from "./load.js";

const session = async (): Promise<WriteSession> => ({ status: "ready", csrfToken: "csrf" });

const parties: PartyView = {
  customers: { status: "ok", data: [] },
  sellers: { status: "ok", data: [] },
  suppliers: { status: "ok", data: [] },
};

const cash: CashView = {
  accounts: { status: "ok", data: [] },
  balances: { status: "ok", data: [] },
  cash: { status: "ok", data: { balanceMinor: "0" } },
};

describe("catalog creates", () => {
  beforeEach(() => {
    cleanup();
  });

  it("reuses the idempotency key when the same customer fails and is sent again", async () => {
    const keys: string[] = [];
    render(
      <PartyLists
        load={async () => parties}
        session={session}
        createParty={async (_csrf, input) => {
          keys.push(input.idempotencyKey);
          expect(input.customer).toBe(true);
          expect(input.seller).toBe(false);
          expect(input.supplier).toBe(false);
          return "error";
        }}
      />,
    );
    const form = await screen.findByRole("group", { name: "Nuevo cliente" });
    fireEvent.change(within(form).getByRole("textbox", { name: "Nombre" }), {
      target: { value: "Ana" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(keys).toHaveLength(1));
    fireEvent.submit(form);
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[0]).toBe(keys[1]);
    expect(screen.getByText("No pudimos guardar.")).toBeInTheDocument();
  });

  it("keeps canje out of consolidated cash in the account form", async () => {
    const saved: Array<{ kind: string; includedInCash: boolean; currency: string }> = [];
    render(
      <CashPosition
        load={async () => cash}
        session={session}
        createAccount={async (_csrf, input) => {
          saved.push(input);
          return "ok";
        }}
      />,
    );
    const form = await screen.findByRole("group", { name: "Nueva cuenta" });
    fireEvent.change(within(form).getByRole("combobox", { name: "Tipo" }), {
      target: { value: "canje" },
    });
    const included = within(form).getByRole("checkbox", { name: "Entra en la caja consolidada" });
    expect(included).toBeDisabled();
    expect(included).not.toBeChecked();
    fireEvent.change(within(form).getByRole("textbox", { name: "Nombre" }), {
      target: { value: "Canje clientes" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      kind: "canje",
      includedInCash: false,
      currency: "ARS",
    });
    expect(await screen.findByText(/Cuenta guardada/)).toBeInTheDocument();
  });
});
