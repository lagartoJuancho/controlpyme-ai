// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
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
    fireEvent.change(select, { target: { value: "sale-1" } });
    expect(chosen).toEqual(["sale-1"]);
    fireEvent.change(select, { target: { value: "manual" } });
    expect(screen.getByRole("textbox", { name: "Identificador" })).toBeInTheDocument();
  });

  it("suggests an expense for invoices and money in or out for transfers", () => {
    expect(suggestedSubject("invoice", true)).toBe("expense");
    expect(suggestedSubject("ticket", false)).toBe("expense");
    expect(suggestedSubject("transfer_receipt", true)).toBe("collection");
    expect(suggestedSubject("transfer_receipt", false)).toBe("payment");
  });
});
