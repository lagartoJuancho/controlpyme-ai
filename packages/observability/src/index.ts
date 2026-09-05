/**
 * Public entrypoint for @controlpyme/observability.
 * Ownership: platform. OpenTelemetry/runtime telemetry belongs to #14.
 * Technical telemetry is not Financial Audit.
 */
export const observabilityPackage = {
  name: "@controlpyme/observability",
  ownership: "platform",
  runtime: "deferred-to-issue-14",
} as const;
