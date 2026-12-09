// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PartyLists } from "./PartyLists.js";
import type { PartyView } from "./types.js";

const view: PartyView = {
  customers: {
    status: "ok",
    data: [{ partyId: "c1", displayName: "Ana", taxId: "30-1", status: "active" }],
  },
  sellers: {
    status: "ok",
    data: [
      {
        partyId: "s1",
        displayName: "Luis",
        taxId: null,
        status: "inactive",
        userId: "user-1",
      },
    ],
  },
  suppliers: { status: "ok", data: [] },
};

describe("PartyLists", () => {
  beforeEach(() => {
    cleanup();
  });

  it("lists customers and sellers and an empty supplier catalog", async () => {
    render(<PartyLists load={async () => view} />);
    expect(await screen.findByText("Ana")).toBeInTheDocument();
    expect(screen.getByText("30-1")).toBeInTheDocument();
    expect(screen.getByText("Luis")).toBeInTheDocument();
    expect(screen.getByText("Inactivo")).toBeInTheDocument();
    expect(screen.getByText("Con usuario")).toBeInTheDocument();
    expect(screen.queryByText("user-1")).not.toBeInTheDocument();
    expect(screen.getByText("Todavía no hay proveedores.")).toBeInTheDocument();
  });

  it("hides suppliers when the role cannot see them", async () => {
    const denied: PartyView = {
      ...view,
      suppliers: { status: "forbidden" },
    };
    render(<PartyLists load={async () => denied} />);
    expect(await screen.findByText("Ana")).toBeInTheDocument();
    expect(screen.getByText("No tenés permiso para ver este dato.")).toBeInTheDocument();
    expect(screen.queryByText("Todavía no hay proveedores.")).not.toBeInTheDocument();
  });

  it("shows the load error without a blank table", async () => {
    const failed: PartyView = {
      customers: { status: "error" },
      sellers: { status: "error" },
      suppliers: { status: "error" },
    };
    render(<PartyLists load={async () => failed} />);
    expect(await screen.findAllByText("No pudimos cargar los datos.")).toHaveLength(3);
  });
});
