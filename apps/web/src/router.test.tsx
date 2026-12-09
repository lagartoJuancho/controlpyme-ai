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
      expect(screen.getByRole("heading", { name: /Inicio/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Panel de situación general/i)).toBeInTheDocument();
  });

  it("renders the Revisión page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/revision"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Revisión/i })).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Comprobantes pendientes de vincular, descartar o convertir/i),
    ).toBeInTheDocument();
  });

  it("renders the Ventas page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/ventas"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Ventas$/i })).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Ventas confirmadas y lo que todavía falta cobrar/i),
    ).toBeInTheDocument();
  });

  it("renders the Gastos page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/gastos"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Gastos$/i })).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Gastos confirmados y lo que todavía falta pagar/i),
    ).toBeInTheDocument();
  });

  it("renders the Caja page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/caja"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Caja$/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Dinero en las cuentas de la empresa/i)).toBeInTheDocument();
  });

  it("renders the Forecast page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/forecast"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Forecast$/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Proyección de caja/i)).toBeInTheDocument();
  });

  it("renders the Comisiones page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/comisiones"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Comisiones$/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Comisiones de vendedores/i)).toBeInTheDocument();
  });

  it("renders the Impuestos page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/impuestos"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Impuestos$/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Gestión fiscal/i)).toBeInTheDocument();
  });

  it("renders the Socios page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/socios"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Socios$/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Retiros de socios/i)).toBeInTheDocument();
  });

  it("renders the Documentos page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/documentos"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Documentos$/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Un vendedor ve solo los que subió/i)).toBeInTheDocument();
  });

  it("renders the Auditoría page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/auditoria"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Auditoría$/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Auditoría global de eventos materiales/i)).toBeInTheDocument();
  });

  it("renders the Configuración page", async () => {
    const history = createMemoryHistory({ initialEntries: ["/configuracion"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Configuración$/i })).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Clientes, vendedores y proveedores de la empresa/i),
    ).toBeInTheDocument();
  });

  it("includes the Shell with navigation for all routes", async () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("navigation", { name: /Navegación principal/i })).toBeInTheDocument();
    });
    expect(screen.getByText("ControlPyme AI")).toBeInTheDocument();
  });

  it("shows placeholder notice on all module pages", async () => {
    const history = createMemoryHistory({ initialEntries: ["/forecast"] });
    const router = createRouter({ routeTree, history });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByText(/Módulo en construcción/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/La navegación y el shell están operativos/i)).toBeInTheDocument();
  });
});
