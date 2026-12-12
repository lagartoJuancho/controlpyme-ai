import { financialRuntimeConfig } from "./financial-config.js";
import { envInputSchema } from "./schema.js";
import { createSecretReference } from "./secret-reference.js";
import {
  ConfigValidationError,
  type EnvSource,
  type HttpRuntimeConfig,
  type PostgresRuntimeConfig,
  type RuntimeConfig,
  type AiExtractionRuntimeConfig,
  type TelegramRuntimeConfig,
  type WorkOSRuntimeConfig,
} from "./types.js";

const REJECTED_SECRET_VALUE_KEYS = [
  "POSTGRES_PASSWORD",
  "DATABASE_URL",
  "REDIS_URL",
  "SENTRY_DSN",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_ACCESS_KEY_ID",
  "OPENAI_API_KEY",
  "CPY_AI_API_KEY",
  "WORKOS_API_KEY",
  "WHATSAPP_ACCESS_TOKEN",
  "CPY_TELEGRAM_BOT_TOKEN",
] as const;

function localDevAuthFromInput(
  input: { APP_ENV?: string; CPY_LOCAL_DEV_AUTH?: string },
  issues: string[],
): boolean {
  if (input.CPY_LOCAL_DEV_AUTH === "true" && input.APP_ENV !== "local") {
    issues.push("CPY_LOCAL_DEV_AUTH=true is refused outside APP_ENV=local");
    return false;
  }
  return input.APP_ENV === "local" && input.CPY_LOCAL_DEV_AUTH === "true";
}

function collectRejectedSecretValues(source: EnvSource): string[] {
  return REJECTED_SECRET_VALUE_KEYS.filter((key) => {
    const value = source[key];
    return typeof value === "string" && value.length > 0;
  }).map(
    (key) => `${key} is not accepted by @controlpyme/config; use a SecretReference or omit it`,
  );
}

function postgresFromInput(
  input: {
    POSTGRES_HOST?: string;
    POSTGRES_PORT?: string;
    POSTGRES_DB?: string;
    POSTGRES_USER?: string;
    POSTGRES_PASSWORD_SECRET_REF?: string;
  },
  issues: string[],
): PostgresRuntimeConfig | undefined {
  const fields = [
    input.POSTGRES_HOST,
    input.POSTGRES_PORT,
    input.POSTGRES_DB,
    input.POSTGRES_USER,
    input.POSTGRES_PASSWORD_SECRET_REF,
  ];
  const present = fields.filter((value) => value !== undefined && value !== "");
  if (present.length === 0) {
    return undefined;
  }

  if (
    !input.POSTGRES_HOST ||
    !input.POSTGRES_PORT ||
    !input.POSTGRES_DB ||
    !input.POSTGRES_USER ||
    !input.POSTGRES_PASSWORD_SECRET_REF
  ) {
    issues.push(
      "postgres requires POSTGRES_HOST, POSTGRES_PORT, POSTGRES_DB, POSTGRES_USER and POSTGRES_PASSWORD_SECRET_REF together",
    );
    return undefined;
  }

  const port = Number(input.POSTGRES_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    issues.push("POSTGRES_PORT must be an integer between 1 and 65535");
    return undefined;
  }

  try {
    return {
      host: input.POSTGRES_HOST,
      port,
      database: input.POSTGRES_DB,
      user: input.POSTGRES_USER,
      password: createSecretReference(input.POSTGRES_PASSWORD_SECRET_REF),
    };
  } catch (error) {
    issues.push(error instanceof Error ? error.message : "Invalid POSTGRES_PASSWORD_SECRET_REF");
    return undefined;
  }
}

function blank(value: string | undefined): boolean {
  return value === undefined || value.trim() === "";
}

function workosFromInput(
  input: {
    WORKOS_CLIENT_ID?: string;
    WORKOS_REDIRECT_URI?: string;
    WORKOS_API_KEY_SECRET_REF?: string;
  },
  issues: string[],
): WorkOSRuntimeConfig | undefined {
  const clientId = input.WORKOS_CLIENT_ID?.trim();
  const redirectUri = input.WORKOS_REDIRECT_URI?.trim();
  const apiKeyRef = input.WORKOS_API_KEY_SECRET_REF?.trim();
  const present = [clientId, redirectUri, apiKeyRef].filter((value) => !blank(value));
  if (present.length === 0) {
    return undefined;
  }
  if (!clientId || !redirectUri || !apiKeyRef) {
    issues.push(
      "WorkOS requires WORKOS_CLIENT_ID, WORKOS_REDIRECT_URI and WORKOS_API_KEY_SECRET_REF together",
    );
    return undefined;
  }
  if (!/^https?:\/\/\S+$/.test(redirectUri)) {
    issues.push("WORKOS_REDIRECT_URI must be an http(s) URL");
    return undefined;
  }
  try {
    return {
      clientId,
      redirectUri,
      apiKey: createSecretReference(apiKeyRef),
    };
  } catch (error) {
    issues.push(error instanceof Error ? error.message : "Invalid WORKOS_API_KEY_SECRET_REF");
    return undefined;
  }
}

function aiExtractionFromInput(
  input: {
    CPY_AI_EXTRACTION_ENABLED?: string;
    CPY_AI_BASE_URL?: string;
    CPY_AI_MODEL?: string;
    CPY_AI_TIMEOUT_MS?: string;
  },
  issues: string[],
): AiExtractionRuntimeConfig {
  const baseUrl = input.CPY_AI_BASE_URL?.trim() || "https://api.openai.com/v1";
  const model = input.CPY_AI_MODEL?.trim() || "gpt-4o-mini";
  const timeoutRaw = input.CPY_AI_TIMEOUT_MS?.trim() || "30000";
  const timeoutMs = Number(timeoutRaw);
  if (
    !/^https:\/\/\S+$/.test(baseUrl) &&
    !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/\S*)?$/.test(baseUrl)
  ) {
    issues.push("CPY_AI_BASE_URL must be an https URL, or http on localhost");
  }
  if (model.length < 1 || model.length > 80 || /\s/.test(model)) {
    issues.push("CPY_AI_MODEL must be a single token");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 120000) {
    issues.push("CPY_AI_TIMEOUT_MS must be an integer between 1000 and 120000");
  }
  return {
    enabled: input.CPY_AI_EXTRACTION_ENABLED !== "false",
    baseUrl: baseUrl.replace(/\/$/, ""),
    model,
    timeoutMs: Number.isInteger(timeoutMs) ? timeoutMs : 30000,
  };
}

function httpFromInput(
  input: {
    HTTP_HOST?: string;
    HTTP_PORT?: string;
  },
  issues: string[],
): HttpRuntimeConfig {
  const host = input.HTTP_HOST ?? "127.0.0.1";
  if (input.HTTP_PORT === undefined || input.HTTP_PORT === "") {
    return { host, port: 3001 };
  }

  const port = Number(input.HTTP_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    issues.push("HTTP_PORT must be an integer between 0 and 65535");
    return { host, port: 3001 };
  }

  return { host, port };
}

export function parseRuntimeConfig(source: EnvSource): RuntimeConfig {
  const rejected = collectRejectedSecretValues(source);
  const parsed = envInputSchema.safeParse(source);
  const issues = [...rejected];

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const path = issue.path.length > 0 ? issue.path.join(".") : "env";
      issues.push(`${path}: ${issue.message}`);
    }
  }

  const postgres = parsed.success ? postgresFromInput(parsed.data, issues) : undefined;
  const workos = parsed.success ? workosFromInput(parsed.data, issues) : undefined;
  const localDevAuth = parsed.success ? localDevAuthFromInput(parsed.data, issues) : false;
  const http = parsed.success
    ? httpFromInput(parsed.data, issues)
    : { host: "127.0.0.1", port: 3001 };
  const aiExtraction = parsed.success
    ? aiExtractionFromInput(parsed.data, issues)
    : {
        enabled: true,
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-4o-mini",
        timeoutMs: 30000,
      };
  const telegram = parsed.success
    ? telegramFromInput(parsed.data, issues)
    : {
        enabled: true,
        botUsername: null,
        publicWebUrl: "http://127.0.0.1:5174",
      };

  if (issues.length > 0) {
    throw new ConfigValidationError(issues);
  }

  const data = parsed.data;
  if (data === undefined) {
    throw new ConfigValidationError(["env: parse failed"]);
  }

  return {
    environment: data.APP_ENV,
    serviceName: data.SERVICE_NAME,
    logLevel: data.LOG_LEVEL ?? "info",
    telemetry: {
      mode: data.TELEMETRY_MODE ?? "disabled",
      ...(data.OTEL_EXPORTER_OTLP_ENDPOINT === undefined
        ? {}
        : { otlpEndpoint: data.OTEL_EXPORTER_OTLP_ENDPOINT }),
    },
    errorTracking: {
      mode: data.ERROR_TRACKING_MODE ?? "disabled",
    },
    http,
    ...(postgres === undefined ? {} : { postgres }),
    ...(workos === undefined ? {} : { workos }),
    localDevAuth,
    aiExtraction,
    telegram,
    financial: financialRuntimeConfig,
  };
}

/**
 * Copies an env source without the raw secret keys that parseRuntimeConfig rejects.
 * The caller keeps the original source for a resolver. This does not authorize
 * putting those values into RuntimeConfig.
 */
export function omitDirectSecretValues(source: EnvSource): EnvSource {
  const next: Record<string, string | undefined> = { ...source };
  for (const key of REJECTED_SECRET_VALUE_KEYS) {
    delete next[key];
  }
  return next;
}

/**
 * Drops raw secret values before parseRuntimeConfig. Only legal for APP_ENV=local.
 * Staging and production must keep failing closed when those keys are present
 * on a direct parseRuntimeConfig call.
 */
export function configEnvWithoutSecretValues(source: EnvSource): EnvSource {
  if (source.APP_ENV !== "local") {
    throw new Error("refusing to strip secret values outside APP_ENV=local");
  }
  return omitDirectSecretValues(source);
}

function localSecretEnvKey(id: string): string {
  return `CPY_LOCAL_SECRET_${id.replaceAll("/", "__")}`;
}

function localSecretValue(source: EnvSource, id: string): string | undefined {
  const named = source[localSecretEnvKey(id)]?.trim();
  if (named) {
    return named;
  }
  if (id === source.POSTGRES_PASSWORD_SECRET_REF?.trim()) {
    const password = source.POSTGRES_PASSWORD?.trim();
    if (password) {
      return password;
    }
  }
  if (id === source.WORKOS_API_KEY_SECRET_REF?.trim()) {
    const apiKey = source.WORKOS_API_KEY?.trim();
    if (apiKey) {
      return apiKey;
    }
  }
  return undefined;
}

/**
 * Resolves a SecretReference from local env or `.env.local` literals.
 * Refuses to run unless APP_ENV=local, even if a caller wires it into another environment.
 * The error text never includes the secret value.
 */
export function createLocalSecretResolver(
  source: EnvSource,
): (secret: import("./secret-reference.js").SecretReference) => Promise<string> {
  return async (secret) => {
    if (source.APP_ENV !== "local") {
      throw new Error("local secret resolver is refused outside APP_ENV=local");
    }
    const value = localSecretValue(source, secret.id);
    if (value === undefined) {
      throw new Error("local secret is unset");
    }
    return value;
  };
}

function normalizePublicWebUrl(raw: string, issues: string[], fallback: string): string {
  const match = /^(https?:\/\/)([^/?#\s]+)([^?#]*)$/i.exec(raw);
  if (match === null || raw.includes("?") || raw.includes("#")) {
    issues.push("CPY_PUBLIC_WEB_URL must be an absolute http or https URL");
    return fallback;
  }
  const authority = match[2] ?? "";
  if (authority.includes("@") || authority === "") {
    issues.push("CPY_PUBLIC_WEB_URL must not include credentials");
    return fallback;
  }
  return raw.replace(/\/$/, "");
}

function telegramFromInput(
  input: {
    APP_ENV?: string;
    CPY_TELEGRAM_BOT_ENABLED?: string;
    CPY_TELEGRAM_BOT_USERNAME?: string;
    CPY_PUBLIC_WEB_URL?: string;
  },
  issues: string[],
): TelegramRuntimeConfig {
  const fallback =
    input.APP_ENV === "production" || input.APP_ENV === "staging"
      ? "https://controlpyme.wooshco.com"
      : "http://127.0.0.1:5174";
  const publicWebUrl = normalizePublicWebUrl(
    input.CPY_PUBLIC_WEB_URL?.trim() || fallback,
    issues,
    fallback,
  );
  const username = input.CPY_TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "") ?? "";
  if (username !== "" && !/^[A-Za-z0-9_]{5,32}$/.test(username)) {
    issues.push("CPY_TELEGRAM_BOT_USERNAME must be a Telegram username");
  }
  return {
    enabled: input.CPY_TELEGRAM_BOT_ENABLED !== "false",
    botUsername: username === "" ? null : username,
    publicWebUrl,
  };
}

/**
 * Reads the optional Telegram bot token from the process environment or a
 * mounted file. The value is never included in an error. Unset means the
 * bot stays off.
 */
export function readTelegramBotToken(
  source: EnvSource,
  readFile: SecretFileReader,
): string | undefined {
  const direct = firstNonEmpty(source, "CPY_TELEGRAM_BOT_TOKEN");
  if (direct !== undefined) {
    return direct;
  }
  const file = firstNonEmpty(source, "CPY_TELEGRAM_BOT_TOKEN_FILE");
  if (file === undefined) {
    return undefined;
  }
  return readMountedFile(readFile, file);
}

export function readAiExtractionApiKey(
  source: EnvSource,
  readFile: SecretFileReader,
): string | undefined {
  const direct = firstNonEmpty(source, "CPY_AI_API_KEY");
  if (direct !== undefined) {
    return direct;
  }
  const file = firstNonEmpty(source, "CPY_AI_API_KEY_FILE");
  if (file === undefined) {
    return undefined;
  }
  return readMountedFile(readFile, file);
}

export function loadRuntimeConfig(source: EnvSource): RuntimeConfig {
  return parseRuntimeConfig(source);
}

function mountedSecretEnvKey(id: string): string {
  return `CPY_SECRET_${id.replaceAll("/", "__")}`;
}

export type SecretFileReader = (path: string) => string;

function readMountedFile(readFile: SecretFileReader, path: string): string {
  let text: string;
  try {
    text = readFile(path);
  } catch {
    throw new Error("mounted secret file cannot be read");
  }
  const value = text.trim();
  if (value === "") {
    throw new Error("mounted secret is empty");
  }
  return value;
}

function firstNonEmpty(source: EnvSource, key: string): string | undefined {
  const value = source[key]?.trim();
  return value === undefined || value === "" ? undefined : value;
}

/**
 * Resolves a SecretReference for APP_ENV=staging or production from process env
 * or a mounted file. Direct parseRuntimeConfig still rejects raw secret keys.
 * The error text never includes the secret value or the file path.
 */
export function createMountedSecretResolver(
  source: EnvSource,
  readFile: SecretFileReader,
): (secret: import("./secret-reference.js").SecretReference) => Promise<string> {
  return async (secret) => {
    if (source.APP_ENV !== "staging" && source.APP_ENV !== "production") {
      throw new Error("mounted secret resolver is refused outside staging and production");
    }
    const namedKey = mountedSecretEnvKey(secret.id);
    const named = firstNonEmpty(source, namedKey);
    if (named !== undefined) {
      return named;
    }
    const namedFile = firstNonEmpty(source, `${namedKey}_FILE`);
    if (namedFile !== undefined) {
      return readMountedFile(readFile, namedFile);
    }
    if (secret.id === source.POSTGRES_PASSWORD_SECRET_REF?.trim()) {
      const password = firstNonEmpty(source, "POSTGRES_PASSWORD");
      if (password !== undefined) {
        return password;
      }
      const passwordFile = firstNonEmpty(source, "POSTGRES_PASSWORD_FILE");
      if (passwordFile !== undefined) {
        return readMountedFile(readFile, passwordFile);
      }
    }
    if (secret.id === source.WORKOS_API_KEY_SECRET_REF?.trim()) {
      const apiKey = firstNonEmpty(source, "WORKOS_API_KEY");
      if (apiKey !== undefined) {
        return apiKey;
      }
      const apiKeyFile = firstNonEmpty(source, "WORKOS_API_KEY_FILE");
      if (apiKeyFile !== undefined) {
        return readMountedFile(readFile, apiKeyFile);
      }
    }
    throw new Error("mounted secret is unset");
  };
}
