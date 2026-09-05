import { Module, type DynamicModule } from "@nestjs/common";
import type { RuntimeConfig } from "@controlpyme/config";
import type { ObservabilityRuntime, ProcessLifecycle } from "@controlpyme/observability";
import { OBSERVABILITY_RUNTIME, PROCESS_LIFECYCLE, RUNTIME_CONFIG } from "./tokens.js";

@Module({})
export class WorkerModule {
  static register(
    config: RuntimeConfig,
    observability: ObservabilityRuntime,
    lifecycle: ProcessLifecycle,
  ): DynamicModule {
    return {
      module: WorkerModule,
      providers: [
        { provide: RUNTIME_CONFIG, useValue: config },
        { provide: OBSERVABILITY_RUNTIME, useValue: observability },
        { provide: PROCESS_LIFECYCLE, useValue: lifecycle },
      ],
    };
  }
}
