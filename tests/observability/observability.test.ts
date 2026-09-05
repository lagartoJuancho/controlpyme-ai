import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createDisabledErrorTracker,
  createProcessLifecycle,
  evaluateReadiness,
  observabilityPackage,
  startObservability,
  startSpan,
} from "@controlpyme/observability";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

describe("observability foundation", () => {
  it("declares that technical telemetry is not Financial Audit", () => {
    expect(observabilityPackage.financialAudit).toBe(false);
    const source = readFileSync(join(repoRoot, "packages/observability/src/index.ts"), "utf8");
    expect(source).toMatch(/not Financial Audit/);
    expect(source).not.toMatch(/auditLogger|AuditEvent|createAuditEvent/);
  });

  it("starts disabled/no-op without registering remote exporters", async () => {
    const runtime = startObservability({
      serviceName: "controlpyme-test",
      environment: "test",
      mode: "disabled",
    });
    expect(runtime.mode).toBe("disabled");
    expect(runtime.spanExporter).toBeUndefined();
    startSpan(runtime, "probe");
    await runtime.shutdown();
  });

  it("exposes resource metadata for service and environment", () => {
    const runtime = startObservability({
      serviceName: "controlpyme-test",
      environment: "local",
      mode: "disabled",
    });
    expect(runtime.resource).toEqual({
      serviceName: "controlpyme-test",
      deploymentEnvironment: "local",
    });
  });

  it("records spans in-memory without remote export", async () => {
    const runtime = startObservability({
      serviceName: "controlpyme-test",
      environment: "test",
      mode: "in-memory",
    });
    startSpan(runtime, "memory-probe");
    const spans = runtime.spanExporter?.getFinishedSpans() ?? [];
    expect(spans.some((span) => span.name === "memory-probe")).toBe(true);
    await runtime.shutdown();
    expect(runtime.spanExporter?.getFinishedSpans()).toEqual([]);
  });

  it("uses a no-op error tracker when none is configured", () => {
    const tracker = createDisabledErrorTracker();
    expect(() => tracker.captureException(new Error("boom"))).not.toThrow();
    const runtime = startObservability({
      serviceName: "controlpyme-test",
      environment: "test",
      mode: "disabled",
    });
    expect(() => runtime.errorTracker.captureException(new Error("boom"))).not.toThrow();
  });

  it("evaluates technical health/readiness without financial checks", () => {
    const runtime = startObservability({
      serviceName: "controlpyme-test",
      environment: "test",
      mode: "disabled",
    });
    const readiness = evaluateReadiness([
      { name: "observability", status: "ok", detail: `mode=${runtime.mode}` },
    ]);
    expect(readiness.ready).toBe(true);
    expect(JSON.stringify(readiness)).not.toMatch(/Cash|Sale|AuditEvent|Receivable/i);
  });

  it("tracks technical process readiness without job or financial semantics", () => {
    const lifecycle = createProcessLifecycle();
    expect(lifecycle.phase).toBe("starting");
    expect(lifecycle.ready).toBe(false);
    lifecycle.markReady();
    expect(lifecycle.ready).toBe(true);
    lifecycle.beginShutdown();
    expect(lifecycle.ready).toBe(false);
    expect(lifecycle.phase).toBe("stopping");
    lifecycle.markStopped();
    expect(lifecycle.phase).toBe("stopped");
    lifecycle.markReady();
    expect(lifecycle.ready).toBe(false);
  });
});
