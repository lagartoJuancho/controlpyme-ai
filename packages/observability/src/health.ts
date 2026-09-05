export const healthStatuses = ["ok", "degraded", "error"] as const;
export type HealthStatus = (typeof healthStatuses)[number];

export type HealthCheckResult = {
  readonly name: string;
  readonly status: HealthStatus;
  readonly detail?: string;
};

export type ReadinessResult = {
  readonly ready: boolean;
  readonly status: HealthStatus;
  readonly checks: readonly HealthCheckResult[];
};

export function evaluateReadiness(checks: readonly HealthCheckResult[]): ReadinessResult {
  const hasError = checks.some((check) => check.status === "error");
  const hasDegraded = checks.some((check) => check.status === "degraded");
  const status: HealthStatus = hasError ? "error" : hasDegraded ? "degraded" : "ok";
  return {
    ready: status === "ok",
    status,
    checks,
  };
}
