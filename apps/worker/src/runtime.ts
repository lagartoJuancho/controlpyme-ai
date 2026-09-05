import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { parseRuntimeConfig, type EnvSource, type RuntimeConfig } from "@controlpyme/config";
import {
  createProcessLifecycle,
  startObservability,
  startSpan,
  type ObservabilityMode,
  type ObservabilityRuntime,
  type ProcessLifecycle,
} from "@controlpyme/observability";
import { WorkerModule } from "./worker.module.js";

export type WorkerRuntime = {
  readonly app: Awaited<ReturnType<typeof NestFactory.createApplicationContext>>;
  readonly config: RuntimeConfig;
  readonly observability: ObservabilityRuntime;
  readonly lifecycle: ProcessLifecycle;
  shutdown(): Promise<void>;
};

function telemetryMode(config: RuntimeConfig): ObservabilityMode {
  return config.telemetry.mode === "in-memory" ? "in-memory" : "disabled";
}

export async function startWorker(env: EnvSource): Promise<WorkerRuntime> {
  const config = parseRuntimeConfig(env);
  const observability = startObservability({
    serviceName: config.serviceName,
    environment: config.environment,
    mode: telemetryMode(config),
  });
  const lifecycle = createProcessLifecycle();
  startSpan(observability, "process.startup");
  try {
    const app = await NestFactory.createApplicationContext(
      WorkerModule.register(config, observability, lifecycle),
      { abortOnError: false, logger: false },
    );
    lifecycle.markReady();
    startSpan(observability, "process.ready");
    let stopped = false;
    return {
      app,
      config,
      observability,
      lifecycle,
      async shutdown() {
        if (stopped) {
          return;
        }
        stopped = true;
        lifecycle.beginShutdown();
        startSpan(observability, "process.shutdown");
        await app.close();
        await observability.shutdown();
        lifecycle.markStopped();
      },
    };
  } catch (error) {
    lifecycle.markFailed();
    observability.errorTracker.captureException(error);
    await observability.shutdown();
    throw error;
  }
}
