/**
 * Public entrypoint for @controlpyme/observability.
 * Ownership: platform. Technical telemetry (logs/metrics/traces/errors) is not Financial Audit.
 * Local/test default is OpenTelemetry no-op with no remote exporters.
 */
export const observabilityPackage = {
  name: "@controlpyme/observability",
  ownership: "platform",
  runtime: "opentelemetry",
  financialAudit: false,
} as const;

export { createDisabledErrorTracker, type ErrorTracker } from "./error-tracking.js";
export {
  evaluateReadiness,
  healthStatuses,
  type HealthCheckResult,
  type HealthStatus,
  type ReadinessResult,
} from "./health.js";
export {
  createProcessLifecycle,
  processPhases,
  type ProcessLifecycle,
  type ProcessPhase,
} from "./process-lifecycle.js";
export {
  observabilityModes,
  platformHealthChecks,
  platformReadiness,
  startObservability,
  startSpan,
  type ObservabilityInit,
  type ObservabilityMode,
  type ObservabilityRuntime,
} from "./start.js";
