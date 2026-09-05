import { context, diag, DiagLogLevel, trace, type Tracer } from "@opentelemetry/api";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import { createDisabledErrorTracker, type ErrorTracker } from "./error-tracking.js";
import { evaluateReadiness, type HealthCheckResult } from "./health.js";

export const observabilityModes = ["disabled", "in-memory"] as const;
export type ObservabilityMode = (typeof observabilityModes)[number];

const DEPLOYMENT_ENVIRONMENT = "deployment.environment";

export type ObservabilityInit = {
  readonly serviceName: string;
  readonly environment: "local" | "test" | "staging" | "production";
  readonly mode: ObservabilityMode;
  readonly errorTracker?: ErrorTracker;
};

export type ObservabilityRuntime = {
  readonly mode: ObservabilityMode;
  readonly serviceName: string;
  readonly environment: string;
  readonly resource: {
    readonly serviceName: string;
    readonly deploymentEnvironment: string;
  };
  readonly tracer: Tracer;
  readonly spanExporter?: InMemorySpanExporter;
  readonly errorTracker: ErrorTracker;
  shutdown(): Promise<void>;
};

function silenceDiagnostics(): void {
  diag.setLogger(
    {
      verbose() {
        return;
      },
      debug() {
        return;
      },
      info() {
        return;
      },
      warn() {
        return;
      },
      error() {
        return;
      },
    },
    DiagLogLevel.NONE,
  );
}

function createResource(init: ObservabilityInit) {
  return resourceFromAttributes({
    "service.name": init.serviceName,
    [DEPLOYMENT_ENVIRONMENT]: init.environment,
  });
}

export function startObservability(init: ObservabilityInit): ObservabilityRuntime {
  silenceDiagnostics();
  const resourceAttributes = {
    serviceName: init.serviceName,
    deploymentEnvironment: init.environment,
  };
  const errorTracker = init.errorTracker ?? createDisabledErrorTracker();

  if (init.mode === "disabled") {
    return {
      mode: "disabled",
      serviceName: init.serviceName,
      environment: init.environment,
      resource: resourceAttributes,
      tracer: trace.getTracer(init.serviceName),
      errorTracker,
      async shutdown() {
        return;
      },
    };
  }

  const exporter = new InMemorySpanExporter();
  const provider = new BasicTracerProvider({
    resource: createResource(init),
    spanProcessors: [new SimpleSpanProcessor(exporter)],
  });
  const tracer = provider.getTracer(init.serviceName);

  return {
    mode: "in-memory",
    serviceName: init.serviceName,
    environment: init.environment,
    resource: resourceAttributes,
    tracer,
    spanExporter: exporter,
    errorTracker,
    async shutdown() {
      await provider.shutdown();
      exporter.reset();
    },
  };
}

export function startSpan(runtime: ObservabilityRuntime, name: string): void {
  const span = runtime.tracer.startSpan(name, undefined, context.active());
  span.end();
}

export function platformHealthChecks(runtime: ObservabilityRuntime): HealthCheckResult[] {
  return [
    {
      name: "observability",
      status: "ok",
      detail: `mode=${runtime.mode}`,
    },
  ];
}

export function platformReadiness(runtime: ObservabilityRuntime) {
  return evaluateReadiness(platformHealthChecks(runtime));
}
