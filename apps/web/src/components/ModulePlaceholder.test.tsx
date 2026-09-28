// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { ModulePlaceholder } from "./ModulePlaceholder.js";

describe("ModulePlaceholder", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("renders the module name", () => {
    render(<ModulePlaceholder moduleName="Test Module" description="Test description" />);

    expect(screen.getByRole("heading", { name: "Test Module" })).toBeInTheDocument();
  });

  it("renders the description", () => {
    render(
      <ModulePlaceholder
        moduleName="Test Module"
        description="This is a test module description."
      />,
    );

    expect(screen.getByText("This is a test module description.")).toBeInTheDocument();
  });

  it("shows construction notice", () => {
    render(<ModulePlaceholder moduleName="Test Module" description="Test description" />);

    expect(screen.getByText("Módulo en construcción")).toBeInTheDocument();
  });

  it("clarifies that navigation is operational", () => {
    render(<ModulePlaceholder moduleName="Test Module" description="Test description" />);

    expect(screen.getByText(/La navegación y el shell están operativos/i)).toBeInTheDocument();
  });

  it("does not include fake KPIs or financial data", () => {
    const { container } = render(
      <ModulePlaceholder moduleName="Test Module" description="Test description" />,
    );

    expect(container.textContent).not.toMatch(/\$|ARS|USD/);
    expect(container.textContent).not.toMatch(/[0-9]+\.[0-9]{2}/);
  });
});
