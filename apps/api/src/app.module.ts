import { Module, type DynamicModule } from "@nestjs/common";
import type { RuntimeConfig } from "@controlpyme/config";
import type { ObservabilityRuntime } from "@controlpyme/observability";
import { HealthController } from "./health.controller.js";
import { OBSERVABILITY_RUNTIME, RUNTIME_CONFIG } from "./tokens.js";

@Module({})
export class AppModule {
  static register(config: RuntimeConfig, observability: ObservabilityRuntime): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController],
      providers: [
        { provide: RUNTIME_CONFIG, useValue: config },
        { provide: OBSERVABILITY_RUNTIME, useValue: observability },
      ],
    };
  }
}
