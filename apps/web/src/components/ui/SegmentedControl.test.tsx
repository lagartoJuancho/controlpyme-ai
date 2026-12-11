// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Banknote, Repeat2 } from "lucide-react";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog.js";
import { ChoicePills, SegmentedControl, type ChoiceOption } from "./SegmentedControl.js";

const OPTIONS: ChoiceOption[] = [
  { value: "transfer", label: "Transferencia" },
  { value: "cash", label: "Efectivo", icon: Banknote },
  { value: "check", label: "Cheque", disabled: true },
  { value: "canje", label: "Canje", icon: Repeat2 },
];

function Controlled({ onChange }: { onChange?: (value: string) => void }) {
  const [value, setValue] = useState("cash");
  return (
    <SegmentedControl
      label="Medio"
      value={value}
      options={OPTIONS}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

describe("SegmentedControl", () => {
  beforeEach(() => {
    cleanup();
  });

  it("is a labelled radiogroup with one checked radio in the Tab order", () => {
    render(<Controlled />);
    const group = screen.getByRole("radiogroup", { name: "Medio" });
    const radios = within(group).getAllByRole("radio");
    expect(radios).toHaveLength(4);
    expect(within(group).getByRole("radio", { name: "Efectivo" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(radios.map((radio) => radio.tabIndex)).toEqual([-1, 0, -1, -1]);
    expect(within(group).getByRole("radio", { name: "Cheque" })).toBeDisabled();
  });

  it("chooses on click", () => {
    const chosen: string[] = [];
    render(<Controlled onChange={(value) => chosen.push(value)} />);
    fireEvent.click(screen.getByRole("radio", { name: "Canje" }));
    expect(chosen).toEqual(["canje"]);
    expect(screen.getByRole("radio", { name: "Canje" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Efectivo" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("moves and chooses with the arrows, skipping disabled options and wrapping", () => {
    const chosen: string[] = [];
    render(<Controlled onChange={(value) => chosen.push(value)} />);
    fireEvent.keyDown(screen.getByRole("radio", { name: "Efectivo" }), { key: "ArrowRight" });
    expect(chosen).toEqual(["canje"]);
    expect(screen.getByRole("radio", { name: "Canje" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("radio", { name: "Canje" }), { key: "ArrowRight" });
    expect(chosen.at(-1)).toBe("transfer");
    fireEvent.keyDown(screen.getByRole("radio", { name: "Transferencia" }), { key: "ArrowLeft" });
    expect(chosen.at(-1)).toBe("canje");
    fireEvent.keyDown(screen.getByRole("radio", { name: "Canje" }), { key: "Home" });
    expect(chosen.at(-1)).toBe("transfer");
    fireEvent.keyDown(screen.getByRole("radio", { name: "Transferencia" }), { key: "End" });
    expect(chosen.at(-1)).toBe("canje");
  });

  it("can start with nothing chosen, keeping the first option reachable", () => {
    render(
      <ChoicePills
        aria-label="Período"
        value=""
        options={[
          { value: "today", label: "Hoy" },
          { value: "month", label: "Este mes" },
        ]}
        onChange={() => {}}
      />,
    );
    const radios = screen.getAllByRole("radio");
    expect(radios.every((radio) => radio.getAttribute("aria-checked") === "false")).toBe(true);
    expect(radios.map((radio) => radio.tabIndex)).toEqual([0, -1]);
    expect(screen.getByRole("radiogroup", { name: "Período" })).toBeInTheDocument();
  });
});

describe("ConfirmDialog", () => {
  beforeEach(() => {
    cleanup();
  });

  it("starts on Cancelar, and Escape or Cancelar never confirm", () => {
    let confirmed = 0;
    let cancelled = 0;
    render(
      <ConfirmDialog
        open
        title="¿Revocar la invitación?"
        description="Ya no va a poder entrar."
        confirmLabel="Revocar invitación"
        onConfirm={() => (confirmed += 1)}
        onCancel={() => (cancelled += 1)}
      />,
    );
    const dialog = screen.getByRole("alertdialog", { name: "¿Revocar la invitación?" });
    expect(dialog).toHaveAccessibleDescription("Ya no va a poder entrar.");
    expect(within(dialog).getByRole("button", { name: "Cancelar" })).toHaveFocus();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(cancelled).toBe(2);
    expect(confirmed).toBe(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Revocar invitación" }));
    expect(confirmed).toBe(1);
  });
});
