// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chooseOption } from "../testing/ui.js";
import { UsersPanel } from "./UsersPanel.js";

describe("UsersPanel", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("invites a user and revokes a pending invitation", async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, method: init?.method ?? "GET", body: init?.body?.toString() });
      if (url === "/auth/me") {
        return json({ csrfToken: "csrf" });
      }
      if (url === "/access/invitations" && init?.method === "POST") {
        return json({ invitation: { id: "inv-1" } });
      }
      if (url.endsWith("/revoke")) {
        return json({ revoked: true });
      }
      return json({
        members: [
          {
            userId: "user-1",
            email: "juan@example.com",
            name: "Juan",
            role: "ADMIN",
            status: "ACTIVE",
          },
        ],
        invitations: calls.some((call) => call.url.endsWith("/revoke"))
          ? []
          : [
              {
                id: "inv-1",
                email: "sofia@example.com",
                displayName: "Sofía",
                role: "ACCOUNTANT",
              },
            ],
      });
    });
    render(<UsersPanel />);
    expect(await screen.findByText("sofia@example.com")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Invitar usuario" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "gaston@example.com" } });
    chooseOption(screen.getByRole("combobox", { name: "Rol" }), "Administrador");
    fireEvent.click(screen.getByRole("button", { name: "Enviar invitación" }));
    await waitFor(() => {
      expect(calls.some((call) => call.body?.includes("gaston@example.com"))).toBe(true);
    });
    const invitation = calls.find((call) => call.body?.includes("gaston@example.com"));
    expect(JSON.parse(invitation?.body ?? "{}")).toEqual({
      email: "gaston@example.com",
      role: "ADMIN",
    });
    fireEvent.click(screen.getByRole("button", { name: "Revocar" }));
    expect(calls.some((call) => call.url.endsWith("/revoke"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Revocar invitación" }));
    await waitFor(() => {
      expect(calls.some((call) => call.url.endsWith("/revoke"))).toBe(true);
    });
  });
});

function json(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
