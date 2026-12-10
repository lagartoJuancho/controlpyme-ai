// @vitest-environment happy-dom
import { afterEach, describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "../routeTree.gen.js";
import type { AppRole } from "../navigation/model.js";

function renderAt(path: string, role: AppRole | null) {
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createRouter({ routeTree, history });
  render(<RouterProvider router={router} />);
  return router;
}

describe("Shell", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the ControlPyme wordmark", async () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    const router = createRouter({
      routeTree,
      history,
    });
    render(<RouterProvider router={router} />);
    await waitFor(() => {
      expect(screen.getAllByText("ControlPyme").length).toBeGreaterThan(0);
    });
  });

  it("shows the admin navigation and hides the empty modules", async () => {
    viSession("ADMIN");
    renderAt("/", "ADMIN");
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Gastos" })).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Inicio" })).toBeInTheDocument();
    expect(screen.getByText("Principal")).toBeInTheDocument();
    expect(screen.getByText("Operación")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Comprobantes" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ventas" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Gastos" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tesorería" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Socios" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Comisiones" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Configuración" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Impuestos" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Forecast" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Auditoría" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo" })).toBeInTheDocument();
  });

  it("limits a seller to their own screens", async () => {
    viSession("SELLER");
    renderAt("/", "SELLER");
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Ventas" })).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Comprobantes" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Comisiones" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Gastos" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Tesorería" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Socios" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Configuración" })).not.toBeInTheDocument();
  });

  it.each(["/gastos", "/tesoreria", "/socios", "/configuracion"])(
    "stops a seller at %s without asking the API for its data",
    async (path) => {
      const requested: string[] = [];
      vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
        requested.push(String(input));
        return new Response(JSON.stringify({ role: "SELLER", csrfToken: "csrf" }), { status: 200 });
      });
      renderAt(path, "SELLER");
      expect(await screen.findByText("No tenés acceso a esta sección")).toBeInTheDocument();
      expect(requested.filter((url) => url !== "/auth/me")).toEqual([]);
    },
  );

  it("shows the workspace name in the header when the session sends it", async () => {
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) =>
      String(input) === "/auth/me"
        ? new Response(
            JSON.stringify({ role: "ADMIN", csrfToken: "csrf", workspaceName: "Trazzo" }),
            { status: 200 },
          )
        : new Response("no", { status: 500 }),
    );
    renderAt("/", "ADMIN");
    expect((await screen.findAllByText("Trazzo")).length).toBeGreaterThan(0);
  });

  it("lets an accountant read the company and hides configuration and Nuevo", async () => {
    viSession("ACCOUNTANT");
    renderAt("/", "ACCOUNTANT");
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Tesorería" })).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Auditoría" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Configuración" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nuevo" })).not.toBeInTheDocument();
  });

  it("hides Nuevo from an owner", async () => {
    viSession("OWNER");
    renderAt("/", "OWNER");
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Gastos" })).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Nuevo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Configuración" })).not.toBeInTheDocument();
  });

  it("marks the active route with aria-current", async () => {
    viSession("ADMIN");
    renderAt("/ventas", "ADMIN");
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Gastos" })).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Ventas" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Gastos" })).not.toHaveAttribute("aria-current");
  });

  it("has accessible navigation and main landmarks", async () => {
    viSession("ADMIN");
    renderAt("/", "ADMIN");
    await waitFor(() => {
      expect(screen.getByRole("navigation", { name: "Navegación principal" })).toBeInTheDocument();
    });
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
});

function viSession(role: AppRole) {
  const fetchMock = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/auth/me")) {
      return new Response(JSON.stringify({ role, csrfToken: "csrf" }), { status: 200 });
    }
    if (url.includes("/documents/reviews")) {
      return new Response("[]", { status: 200 });
    }
    return new Response("no", { status: 500 });
  };
  vi.stubGlobal("fetch", fetchMock);
}
