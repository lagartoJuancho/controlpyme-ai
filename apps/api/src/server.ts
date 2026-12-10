import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { MAX_DOCUMENT_BYTES } from "@controlpyme/persistence";
import { parseRuntimeConfig, type EnvSource, type RuntimeConfig } from "@controlpyme/config";
import {
  startObservability,
  type ObservabilityMode,
  type ObservabilityRuntime,
} from "@controlpyme/observability";
import {
  AppModule,
  resolveCatalog,
  resolvePreTenant,
  resolveWorkosClient,
  type ApiAppOptions,
} from "./app.module.js";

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
  options?: ApiAppOptions,
): Promise<NestFastifyApplication> {
  const workosClient = await resolveWorkosClient(config, options);
  const preTenant = await resolvePreTenant(config, options);
  const catalog = await resolveCatalog(config, options);
  const ownsCatalog = options?.catalog === undefined;
  try {
    const app = await NestFactory.create<NestFastifyApplication>(
      AppModule.register(config, observability, {
        ...options,
        workosClient,
        preTenant,
        catalog,
      }),
      new FastifyAdapter({ logger: false, trustProxy: true }),
      { abortOnError: false, logger: false },
    );
    await app.register(import("@fastify/multipart"), {
      limits: {
        fileSize: MAX_DOCUMENT_BYTES,
        files: 1,
        fields: 8,
        fieldSize: 1024,
        fieldNameSize: 100,
      },
      throwFileSizeLimit: true,
    });
    await app.register(import("@fastify/cookie"));
    app
      .getHttpAdapter()
      .getInstance()
      .addHook("onClose", async () => {
        await preTenant.close();
        if (ownsCatalog) {
          await catalog.close();
        }
      });
    return app;
  } catch (error) {
    await preTenant.close();
    if (ownsCatalog) {
      await catalog.close();
    }
    throw error;
  }
}

export async function startApi(env: EnvSource, options?: ApiAppOptions): Promise<ApiRuntime> {
  const config = parseRuntimeConfig(env);
  const observability = startObservability({
    serviceName: config.serviceName,
    environment: config.environment,
    mode: telemetryMode(config),
  });
  const app = await createApiApp(config, observability, options);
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
