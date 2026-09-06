import { createRoot } from "react-dom/client";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { App } from "./App.js";

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});

describe("web application shell", () => {
  let container: HTMLDivElement | undefined;
  let root: ReturnType<typeof createRoot> | undefined;

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    root = undefined;
    container = undefined;
  });

  it("mounts the technical shell and unmounts cleanly", () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => {
      root?.render(<App />);
    });
    expect(container.textContent).toContain("ControlPyme AI");
    expect(container.textContent).toContain("Application shell");
    expect(container.textContent).not.toMatch(/sale|expense|invoice|tax|commission|caja/i);
    act(() => {
      root?.unmount();
    });
    expect(container.textContent).toBe("");
    root = undefined;
  });
});
