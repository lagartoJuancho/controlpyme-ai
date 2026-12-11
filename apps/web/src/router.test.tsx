// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen.js";

describe("Router", () => {
  beforeEach(() => {
    // Clear any previous renders
    document.body.innerHTML = "";
  });

  it("renders the Inicio page at root path", async () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Inicio$/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Situación de la empresa/i })).toBeInTheDocument();
    });
  });

  it("renders the Revisión page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/revision"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Comprobantes$/i })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /Por revisar/i })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });
  });

  it("renders the Ventas page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/ventas"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Ventas$/i })).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Ventas confirmadas y lo que todavía falta cobrar/i }),
      ).toBeInTheDocument();
    });
  });

  it("renders the Gastos page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/gastos"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Gastos$/i })).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Gastos confirmados y lo que todavía falta pagar/i }),
      ).toBeInTheDocument();
    });
  });

  it("renders the Caja page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/caja"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Tesorería$/i })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /Cuentas y saldos/i })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });
  });

  it("renders the Forecast page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/forecast"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Forecast$/i })).toBeInTheDocument();
      expect(screen.getByText(/Proyección de caja/i)).toBeInTheDocument();
    });
  });

  it("renders the Comisiones page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/comisiones"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Comisiones$/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Comisiones de vendedores/i })).toBeInTheDocument();
    });
  });

  it("renders the Impuestos page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/impuestos"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Impuestos$/i })).toBeInTheDocument();
      expect(screen.getByText(/Gestión fiscal/i)).toBeInTheDocument();
    });
  });

  it("renders the Socios page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/socios"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Socios$/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Retiros de socios/i })).toBeInTheDocument();
    });
  });

  it("renders the Documentos page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/documentos"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Comprobantes$/i })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /Por revisar/i })).toBeInTheDocument();
    });
  });

  it("renders the Auditoría page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/auditoria"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Auditoría$/i })).toBeInTheDocument();
      expect(screen.getByText(/Auditoría global de eventos materiales/i)).toBeInTheDocument();
    });
  });

  it("renders the Configuración page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/configuracion"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Cuentas y cajas" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Alta y listado de cuentas." }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByText(/El armado de la empresa, separado de la operación del día/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Configuración" })).not.toBeInTheDocument();
  });

  it("opens the Configuración section named in the query", async () => {
    const history = createMemoryHistory({
      initialEntries: ["/configuracion?seccion=auditoria"],
    });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: "Auditoría" })).toBeInTheDocument();
      expect(screen.getByText(/Auditoría global de eventos materiales/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("includes the Shell with navigation for all routes", async () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("navigation", { name: /Navegación principal/i })).toBeInTheDocument();
    });
    expect(screen.getAllByText("ControlPyme").length).toBeGreaterThan(0);
  });

  it("shows placeholder notice on all module pages", async () => {
    const history = createMemoryHistory({ initialEntries: ["/forecast"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByText(/Módulo en construcción/i)).toBeInTheDocument();
      expect(screen.getByText(/La navegación y el shell están operativos/i)).toBeInTheDocument();
    });
  });
});
