// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { chooseOption } from "../testing/ui.js";
import { SubjectPicker } from "./SubjectPicker.js";
import { suggestedSubject } from "./subjects.js";

const options = async () => [{ id: "sale-1", label: "09/12/2026 · Mesada" }];

describe("SubjectPicker", () => {
  beforeEach(() => {
    cleanup();
  });

  it("picks an operation by name and only asks for the identifier when it is not listed", async () => {
    const chosen: string[] = [];
    render(
      <SubjectPicker
        type="sale"
        value=""
        onChange={(value) => chosen.push(value)}
        loadOptions={options}
      />,
    );
    const select = await screen.findByRole("combobox", { name: "Elegir operación" });
    expect(screen.queryByRole("textbox", { name: "Identificador" })).not.toBeInTheDocument();
    chooseOption(select, "09/12/2026 · Mesada");
    expect(chosen).toEqual(["sale-1"]);
    chooseOption(select, "No está en la lista");
    expect(screen.getByRole("textbox", { name: "Identificador" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Identificador" }), {
      target: { value: "otra" },
    });
    expect(chosen.at(-1)).toBe("otra");
  });

  it("suggests an expense for invoices and money in or out for transfers", () => {
    expect(suggestedSubject("invoice", true)).toBe("expense");
    expect(suggestedSubject("ticket", false)).toBe("expense");
    expect(suggestedSubject("transfer_receipt", true)).toBe("collection");
    expect(suggestedSubject("transfer_receipt", false)).toBe("payment");
  });
});
