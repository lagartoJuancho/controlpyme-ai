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
import { startExtractionWorker } from "./extraction/worker.js";
import { startTelegramPoller } from "./messaging/poller.js";
import { createReceiptNotifier } from "./messaging/receipt-notifier.js";
import { createTelegramClient } from "./messaging/telegram.js";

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
  const telegramAdapter =
    options?.telegramBot === undefined
      ? undefined
      : createTelegramClient({ token: options.telegramBot.token });
  const extraction =
    options?.extractionWorker === undefined
      ? undefined
      : startExtractionWorker({
          catalog,
          ...(telegramAdapter === undefined
            ? {}
            : {
                afterSave: createReceiptNotifier({
                  catalog,
                  adapter: telegramAdapter,
                  publicWebUrl: config.telegram.publicWebUrl,
                }),
              }),
          ai: {
            enabled: config.aiExtraction.enabled,
            baseUrl: config.aiExtraction.baseUrl,
            model: config.aiExtraction.model,
            timeoutMs: config.aiExtraction.timeoutMs,
            ...(options.extractionWorker.apiKey === undefined
              ? {}
              : { apiKey: options.extractionWorker.apiKey }),
          },
        });
  const telegram =
    options?.telegramBot?.poll === true
      ? startTelegramPoller({
          token: options.telegramBot.token,
          catalog,
          publicWebUrl: config.telegram.publicWebUrl,
        })
      : undefined;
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
        extraction?.stop();
        telegram?.stop();
        await preTenant.close();
        if (ownsCatalog) {
          await catalog.close();
        }
      });
    return app;
  } catch (error) {
    extraction?.stop();
    telegram?.stop();
    await preTenant.close();
    if (ownsCatalog) {
      await catalog.close();
    }
    throw error;
  }
}

export async function startApi(env: EnvSource, options?: ApiAppOptions): Promise<ApiRuntime> {
  const config = parseRuntimeConfig(env);
  const extractionWorker =
    options?.extractionWorker !== undefined || !extractionWorkerEnabled(env, config)
      ? options?.extractionWorker
      : config.postgres === undefined
        ? undefined
        : { apiKey: options?.extractionApiKey };
  const telegramBot =
    options?.telegramBot !== undefined || !telegramPollerEnabled(env, config, options)
      ? options?.telegramBot
      : {
          token: options?.telegramBotToken ?? "",
          poll: true,
        };
  const observability = startObservability({
    serviceName: config.serviceName,
    environment: config.environment,
    mode: telemetryMode(config),
  });
  const app = await createApiApp(config, observability, {
    ...options,
    ...(extractionWorker === undefined ? {} : { extractionWorker }),
    ...(telegramBot === undefined || telegramBot.token === "" ? {} : { telegramBot }),
  });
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

function telegramPollerEnabled(
  env: EnvSource,
  config: RuntimeConfig,
  options: ApiAppOptions | undefined,
): boolean {
  if (!config.telegram.enabled || options?.telegramBotToken === undefined) {
    return false;
  }
  if (config.postgres === undefined) {
    return false;
  }
  if (config.environment === "test" && env.CPY_TELEGRAM_BOT_ENABLED !== "true") {
    return false;
  }
  return true;
}

function extractionWorkerEnabled(env: EnvSource, config: RuntimeConfig): boolean {
  if (env.CPY_EXTRACTION_WORKER_ENABLED === "false" || config.postgres === undefined) {
    return false;
  }
  if (config.environment === "test" && env.CPY_EXTRACTION_WORKER_ENABLED !== "true") {
    return false;
  }
  return true;
}
