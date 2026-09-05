import { describe, expect, it } from "vitest";
import { attachShutdownSignals } from "./signals.js";

describe("worker signal handling", () => {
  it("runs shutdown once for SIGTERM and ignores a second signal", async () => {
    const listeners = new Map<string, Array<() => void>>();
    const host = {
      on(event: "SIGINT" | "SIGTERM", listener: () => void) {
        const current = listeners.get(event) ?? [];
        current.push(listener);
        listeners.set(event, current);
      },
    };

    let calls = 0;
    const shutdown = async () => {
      calls += 1;
    };
    const invoke = attachShutdownSignals(shutdown, host);

    listeners.get("SIGTERM")?.[0]?.();
    listeners.get("SIGTERM")?.[0]?.();
    listeners.get("SIGINT")?.[0]?.();
    await invoke();
    expect(calls).toBe(1);
  });

  it("runs shutdown once for SIGINT", async () => {
    const listeners = new Map<string, Array<() => void>>();
    const host = {
      on(event: "SIGINT" | "SIGTERM", listener: () => void) {
        const current = listeners.get(event) ?? [];
        current.push(listener);
        listeners.set(event, current);
      },
    };

    let calls = 0;
    const shutdown = async () => {
      calls += 1;
    };
    attachShutdownSignals(shutdown, host);
    listeners.get("SIGINT")?.[0]?.();
    await Promise.resolve();
    expect(calls).toBe(1);
  });
});
