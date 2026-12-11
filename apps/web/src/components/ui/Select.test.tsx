// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { Drawer } from "./Drawer.js";
import { Select, type SelectOption } from "./Select.js";

const MEDIUMS: SelectOption[] = [
  { value: "transfer", label: "Transferencia" },
  { value: "cash", label: "Efectivo", description: "Caja chica" },
  { value: "check", label: "Cheque", disabled: true },
  { value: "canje", label: "Canje" },
];

function Controlled({
  options = MEDIUMS,
  initial = "",
  onChange,
  ...props
}: {
  options?: SelectOption[];
  initial?: string;
  onChange?: (value: string) => void;
  searchable?: boolean | "auto";
  disabled?: boolean;
  name?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Select
      label="Medio"
      placeholder="Elegí un medio"
      value={value}
      options={options}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
      {...props}
    />
  );
}

describe("Select", () => {
  beforeEach(() => {
    cleanup();
  });

  it("is a labelled combobox that shows the placeholder until something is chosen", () => {
    render(<Controlled />);
    const trigger = screen.getByRole("combobox", { name: "Medio" });
    expect(trigger).toHaveAttribute("aria-haspopup", "listbox");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveTextContent("Elegí un medio");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("opens a listbox in a portal on document.body and chooses with the mouse", () => {
    const chosen: string[] = [];
    const { container } = render(<Controlled onChange={(value) => chosen.push(value)} />);
    const trigger = screen.getByRole("combobox", { name: "Medio" });
    fireEvent.click(trigger);
    const listbox = screen.getByRole("listbox", { name: "Medio" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls", listbox.id);
    expect(container.contains(listbox)).toBe(false);
    expect(document.body.contains(listbox)).toBe(true);
    expect(within(listbox).getAllByRole("option")).toHaveLength(4);
    expect(screen.getByRole("option", { name: "Efectivo" })).toHaveAccessibleDescription(
      "Caja chica",
    );
    fireEvent.click(screen.getByRole("option", { name: "Efectivo" }));
    expect(chosen).toEqual(["cash"]);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent("Efectivo");
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    expect(screen.getByRole("option", { name: "Efectivo" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("option", { name: "Canje" })).toHaveAttribute("aria-selected", "false");
  });

  it("moves with the keyboard, skips disabled options and chooses with Enter", () => {
    const chosen: string[] = [];
    render(<Controlled onChange={(value) => chosen.push(value)} />);
    const trigger = screen.getByRole("combobox", { name: "Medio" });
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const active = () =>
      document.getElementById(trigger.getAttribute("aria-activedescendant") ?? "")?.textContent;
    expect(active()).toBe("Transferencia");
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(active()).toContain("Efectivo");
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(active()).toBe("Canje");
    fireEvent.keyDown(trigger, { key: "ArrowUp" });
    expect(active()).toContain("Efectivo");
    fireEvent.keyDown(trigger, { key: "End" });
    expect(active()).toBe("Canje");
    fireEvent.keyDown(trigger, { key: "Home" });
    expect(active()).toBe("Transferencia");
    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(chosen).toEqual(["transfer"]);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("jumps by typing the first letters", () => {
    const chosen: string[] = [];
    render(<Controlled onChange={(value) => chosen.push(value)} />);
    const trigger = screen.getByRole("combobox", { name: "Medio" });
    fireEvent.keyDown(trigger, { key: "c" });
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(chosen).toEqual(["canje"]);
  });

  it("closes with Escape without choosing and gives focus back to the trigger", () => {
    const chosen: string[] = [];
    render(<Controlled initial="cash" onChange={(value) => chosen.push(value)} />);
    const trigger = screen.getByRole("combobox", { name: "Medio" });
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(chosen).toEqual([]);
    expect(trigger).toHaveTextContent("Efectivo");
    expect(trigger).toHaveFocus();
  });

  it("closes when the user presses outside", () => {
    render(
      <div>
        <Controlled />
        <button type="button">Afuera</button>
      </div>,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Medio" }));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("button", { name: "Afuera" }));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("keeps only one menu open at a time", () => {
    render(
      <div>
        <Controlled />
        <Select
          aria-label="Cuenta"
          value=""
          options={[{ value: "a", label: "Banco" }]}
          onChange={() => {}}
        />
      </div>,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Medio" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Cuenta" }));
    expect(screen.getAllByRole("listbox")).toHaveLength(1);
    expect(screen.getByRole("listbox", { name: "Cuenta" })).toBeInTheDocument();
  });

  it("filters long lists with the inline search", () => {
    const clients = Array.from({ length: 12 }, (_, index) => ({
      value: `c${index}`,
      label: index === 7 ? "Constructora Núñez" : `Cliente ${index}`,
    }));
    const chosen: string[] = [];
    render(<Controlled options={clients} onChange={(value) => chosen.push(value)} />);
    fireEvent.click(screen.getByRole("combobox", { name: "Medio" }));
    const search = screen.getByRole("textbox", { name: "Buscar" });
    expect(search).toHaveFocus();
    fireEvent.change(search, { target: { value: "nunez" } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    fireEvent.keyDown(search, { key: "Enter" });
    expect(chosen).toEqual(["c7"]);
    fireEvent.click(screen.getByRole("combobox", { name: "Medio" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar" }), {
      target: { value: "zzz" },
    });
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText("Sin resultados para “zzz”.")).toBeInTheDocument();
  });

  it("does not open when disabled and posts its value through a hidden input", () => {
    const { container } = render(<Controlled disabled initial="canje" name="medium" />);
    const trigger = screen.getByRole("combobox", { name: "Medio" });
    expect(trigger).toBeDisabled();
    fireEvent.click(trigger);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(container.querySelector('input[type="hidden"][name="medium"]')).toHaveValue("canje");
  });

  it("works with an external <label htmlFor> and with aria-label", () => {
    render(
      <div>
        <label htmlFor="cuenta">Cuenta destino</label>
        <Select id="cuenta" value="" options={MEDIUMS} onChange={() => {}} />
        <Select aria-label="Moneda" value="" options={MEDIUMS} onChange={() => {}} />
      </div>,
    );
    expect(screen.getByRole("combobox", { name: "Cuenta destino" })).toHaveAttribute(
      "id",
      "cuenta",
    );
    expect(screen.getByRole("combobox", { name: "Moneda" })).toBeInTheDocument();
  });

  it("inside a drawer, Escape closes the menu but not the drawer", () => {
    let closed = 0;
    render(
      <Drawer open title="Registrar cobro" onClose={() => (closed += 1)}>
        <Controlled />
      </Drawer>,
    );
    const trigger = screen.getByRole("combobox", { name: "Medio" });
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(closed).toBe(0);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(closed).toBe(1);
  });
});
