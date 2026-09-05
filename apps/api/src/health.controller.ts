import { Controller, Get, Inject } from "@nestjs/common";
import { platformReadiness, type ObservabilityRuntime } from "@controlpyme/observability";
import { OBSERVABILITY_RUNTIME } from "./tokens.js";

@Controller()
export class HealthController {
  constructor(
    @Inject(OBSERVABILITY_RUNTIME) private readonly observability: ObservabilityRuntime,
  ) {}

  @Get("health")
  health(): { status: "ok" } {
    return { status: "ok" };
  }

  @Get("ready")
  ready() {
    const readiness = platformReadiness(this.observability);
    return {
      ready: readiness.ready,
      status: readiness.status,
      checks: readiness.checks,
    };
  }
}
