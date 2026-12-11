import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InfoTooltip } from "./InfoTooltip.js";

describe("InfoTooltip", () => {
  it("names the button with the help and shows it on hover and focus", () => {
    render(<InfoTooltip text="Mandá fotos o PDF de comprobantes por chat privado." />);
    const button = screen.getByRole("button", {
      name: "Mandá fotos o PDF de comprobantes por chat privado.",
    });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    fireEvent.mouseEnter(button);
    expect(screen.getByText("Mandá fotos o PDF de comprobantes por chat privado.")).toBeVisible();

    fireEvent.mouseLeave(button);
    expect(
      screen.queryByText("Mandá fotos o PDF de comprobantes por chat privado."),
    ).not.toBeInTheDocument();

    fireEvent.focus(button);
    expect(screen.getByText("Mandá fotos o PDF de comprobantes por chat privado.")).toBeVisible();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByText("Mandá fotos o PDF de comprobantes por chat privado."),
    ).not.toBeInTheDocument();
  });
});
