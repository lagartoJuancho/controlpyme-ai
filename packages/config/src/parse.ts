import { financialRuntimeConfig } from "./financial-config.js";
import { envInputSchema } from "./schema.js";
import { createSecretReference } from "./secret-reference.js";
import {
  ConfigValidationError,
  type EnvSource,
  type HttpRuntimeConfig,
  type PostgresRuntimeConfig,
  type RuntimeConfig,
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
  "WORKOS_API_KEY",
  "WHATSAPP_ACCESS_TOKEN",
] as const;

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
  const http = parsed.success
    ? httpFromInput(parsed.data, issues)
    : { host: "127.0.0.1", port: 3001 };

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
    financial: financialRuntimeConfig,
  };
}

export function loadRuntimeConfig(source: EnvSource): RuntimeConfig {
  return parseRuntimeConfig(source);
}
