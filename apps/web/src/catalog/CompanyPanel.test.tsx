// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CompanyPanel } from "./CompanyPanel.js";

describe("CompanyPanel", () => {
  it("shows the company CUIT and saves an edit", async () => {
    const saved: { legalName: string; taxId: string | null }[] = [];
    render(
      <CompanyPanel
        load={async () => ({
          status: "ok",
          data: { legalName: "Taller Norte SRL", taxId: null },
        })}
        session={async () => ({ status: "ready", csrfToken: "csrf" })}
        save={async (_csrf, input) => {
          saved.push({ legalName: input.legalName, taxId: input.taxId });
          return "ok";
        }}
      />,
    );
    expect(await screen.findByRole("heading", { name: "Empresa" })).toBeInTheDocument();
    expect(screen.getByLabelText("Razón social")).toHaveValue("Taller Norte SRL");
    fireEvent.change(screen.getByLabelText("CUIT"), { target: { value: "30-71234567-8" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(saved).toEqual([{ legalName: "Taller Norte SRL", taxId: "30-71234567-8" }]),
    );
    expect(screen.getByText("Guardado.")).toBeInTheDocument();
  });

  it("explains when the workspace has no company row", async () => {
    render(
      <CompanyPanel
        load={async () => ({ status: "missing" })}
        session={async () => ({ status: "hidden" })}
      />,
    );
    expect(
      await screen.findByText("No hay una empresa cargada en este espacio."),
    ).toBeInTheDocument();
  });
});
