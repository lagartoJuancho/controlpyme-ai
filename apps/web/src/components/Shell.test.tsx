// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "../routeTree.gen.js";

describe("Shell", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("renders the application title", async () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByText("ControlPyme AI")).toBeInTheDocument();
    });
  });

  it("renders all navigation groups", async () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByText("Posición y trabajo")).toBeInTheDocument();
    });
    expect(screen.getByText("Ciclo comercial")).toBeInTheDocument();
    expect(screen.getByText("Obligaciones y socios")).toBeInTheDocument();
    expect(screen.getByText("Respaldo y administración")).toBeInTheDocument();
  });

  it("renders all 13 navigation links", async () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Inicio" })).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Revisión" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ventas" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Gastos" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Caja" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cheques" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Forecast" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Comisiones" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Impuestos" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Socios" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Documentos" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Auditoría" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Configuración" })).toBeInTheDocument();
  });

  it("marks the active route with aria-current", async () => {
    const history = createMemoryHistory({ initialEntries: ["/ventas"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      const ventasLink = screen.getByRole("link", { name: "Ventas" });
      expect(ventasLink).toHaveAttribute("aria-current", "page");
    });

    const gastosLink = screen.getByRole("link", { name: "Gastos" });
    expect(gastosLink).not.toHaveAttribute("aria-current");
  });

  it("has accessible navigation landmark", async () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("navigation", { name: "Navegación principal" })).toBeInTheDocument();
    });
  });

  it("has accessible main content landmark", async () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("main")).toBeInTheDocument();
    });
  });
});
