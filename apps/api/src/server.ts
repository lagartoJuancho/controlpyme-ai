import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { parseRuntimeConfig, type EnvSource, type RuntimeConfig } from "@controlpyme/config";
import {
  startObservability,
  type ObservabilityMode,
  type ObservabilityRuntime,
} from "@controlpyme/observability";
import { AppModule } from "./app.module.js";

export type ApiRuntime = {
  readonly app: NestFastifyApplication;
  readonly config: RuntimeConfig;
  readonly observability: ObservabilityRuntime;
  readonly url: string;
  shutdown(): Promise<void>;
};

function telemetryMode(config: RuntimeConfig): ObservabilityMode {
  return config.telemetry.mode === "in-memory" ? "in-memory" : "disabled";
}

export async function createApiApp(
  config: RuntimeConfig,
  observability: ObservabilityRuntime,
): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.register(config, observability),
    new FastifyAdapter({ logger: false }),
    { abortOnError: false, logger: false },
  );

  // Register @fastify/cookie for session cookies
  await app.register(import("@fastify/cookie"));

  return app;
}

export async function startApi(env: EnvSource): Promise<ApiRuntime> {
  const config = parseRuntimeConfig(env);
  const observability = startObservability({
    serviceName: config.serviceName,
    environment: config.environment,
    mode: telemetryMode(config),
  });
  const app = await createApiApp(config, observability);
  await app.listen({
    host: config.http.host,
    port: config.http.port,
  });
  const url = await app.getUrl();
  let stopped = false;
  return {
    app,
    config,
    observability,
    url,
    async shutdown() {
      if (stopped) {
        return;
      }
      stopped = true;
      await app.close();
      await observability.shutdown();
    },
  };
}
