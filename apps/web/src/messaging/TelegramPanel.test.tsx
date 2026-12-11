import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TelegramPanel } from "./TelegramPanel.js";

describe("TelegramPanel", () => {
  it("shows the start command and unlinks a connected account", async () => {
    const write = vi.fn(async () => "ok" as const);
    const { unmount } = render(
      <TelegramPanel
        loadStatus={async () => ({
          configured: true,
          botUsername: "ControlPymeBot",
          linked: false,
          externalUsername: null,
          linkedAt: null,
        })}
        createCode={async () => ({
          code: "ABCD2345",
          expiresAt: "2026-12-11T12:10:00.000Z",
          botUsername: "ControlPymeBot",
        })}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Vincular mi Telegram" }));
    expect(await screen.findByText("/start ABCD2345")).toBeInTheDocument();
    expect(screen.getByText(/@ControlPymeBot/)).toBeInTheDocument();
    unmount();

    render(
      <TelegramPanel
        loadStatus={async () => ({
          configured: true,
          botUsername: "ControlPymeBot",
          linked: true,
          externalUsername: "ada",
          linkedAt: "2026-12-11T12:00:00.000Z",
        })}
        unlink={write}
      />,
    );
    expect(await screen.findByText("Vinculado @ada")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Desvincular" }));
    await waitFor(() => expect(write).toHaveBeenCalled());
  });

  it("says the bot is not configured", async () => {
    render(
      <TelegramPanel
        loadStatus={async () => ({
          configured: false,
          botUsername: null,
          linked: false,
          externalUsername: null,
          linkedAt: null,
        })}
      />,
    );
    expect(
      await screen.findByText("El bot de Telegram no está configurado en este servidor."),
    ).toBeInTheDocument();
  });
});
