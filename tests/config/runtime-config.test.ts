import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  appEnvironments,
  ConfigValidationError,
  configEnvWithoutSecretValues,
  createLocalSecretResolver,
  createMountedSecretResolver,
  createSecretReference,
  readAiExtractionApiKey,
  readTelegramBotToken,
  isSecretReference,
  loadRuntimeConfig,
  parseRuntimeConfig,
} from "@controlpyme/config";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function exampleEnv(): Record<string, string> {
  const text = readFileSync(join(repoRoot, ".env.example"), "utf8");
  const env: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) {
      continue;
    }
    const separator = trimmed.indexOf("=");
    if (separator < 0) {
      continue;
    }
    env[trimmed.slice(0, separator)] = trimmed.slice(separator + 1);
  }
  return env;
}

const validLocal = {
  APP_ENV: "local",
  SERVICE_NAME: "controlpyme-local",
} as const;

describe("runtime config", () => {
  it("parses a valid local environment with safe defaults", () => {
    const config = parseRuntimeConfig(validLocal);
    expect(config.environment).toBe("local");
    expect(config.serviceName).toBe("controlpyme-local");
    expect(config.logLevel).toBe("info");
    expect(config.telemetry.mode).toBe("disabled");
    expect(config.errorTracking.mode).toBe("disabled");
    expect(config.financial.loaded).toBe(false);
    expect(config.postgres).toBeUndefined();
    expect(config.workos).toBeUndefined();
    expect(config.http).toEqual({ host: "127.0.0.1", port: 3001 });
    expect(config.aiExtraction).toEqual({
      enabled: true,
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4o-mini",
      timeoutMs: 30000,
    });
    expect(config.telegram).toEqual({
      enabled: true,
      botUsername: null,
      publicWebUrl: "http://127.0.0.1:5174",
    });
    expect(config).not.toHaveProperty("apiKey");
  });

  it("reads the extraction key from a mounted file and refuses it inside parsed config", () => {
    expect(() => parseRuntimeConfig({ ...validLocal, CPY_AI_API_KEY: "do-not-parse" })).toThrow(
      /CPY_AI_API_KEY/,
    );
    const files = new Map([["/run/secrets/ai", "  mounted-key  \n"]]);
    expect(
      readAiExtractionApiKey({ CPY_AI_API_KEY_FILE: "/run/secrets/ai" }, (path) => {
        const value = files.get(path);
        if (value === undefined) {
          throw new Error("missing");
        }
        return value;
      }),
    ).toBe("mounted-key");
    expect(() =>
      readAiExtractionApiKey({ CPY_AI_API_KEY_FILE: "/missing" }, () => {
        throw new Error("ENOENT /missing");
      }),
    ).toThrow(/cannot be read/);
    expect(() =>
      parseRuntimeConfig({ ...validLocal, CPY_TELEGRAM_BOT_TOKEN: "do-not-parse" }),
    ).toThrow(/CPY_TELEGRAM_BOT_TOKEN/);
    expect(
      readTelegramBotToken({ CPY_TELEGRAM_BOT_TOKEN_FILE: "/run/secrets/ai" }, (path) => {
        const value = files.get(path);
        if (value === undefined) {
          throw new Error("missing");
        }
        return value;
      }),
    ).toBe("mounted-key");
    expect(parseRuntimeConfig({ ...validLocal, APP_ENV: "production" }).telegram.publicWebUrl).toBe(
      "https://controlpyme.wooshco.com",
    );
  });

  it.each(appEnvironments)("accepts environment %s", (environment) => {
    const config = parseRuntimeConfig({
      APP_ENV: environment,
      SERVICE_NAME: `controlpyme-${environment}`,
    });
    expect(config.environment).toBe(environment);
  });

  it("parses .env.example deterministically without secret values", () => {
    const first = loadRuntimeConfig(exampleEnv());
    const second = loadRuntimeConfig(exampleEnv());
    expect(first).toEqual(second);
    expect(first.postgres?.password).toEqual(createSecretReference("local/dev-postgres-password"));
    expect(first.workos?.apiKey).toEqual(createSecretReference("local/dev-workos-api-key"));
    expect(first.workos?.clientId).toBe("client_local_example");
    expect(first.localDevAuth).toBe(false);
    expect(first.postgres?.user).toBe("controlpyme_runtime");
    expect(isSecretReference(first.postgres?.password)).toBe(true);
    expect(isSecretReference(first.workos?.apiKey)).toBe(true);
    expect(JSON.stringify(first)).not.toMatch(/controlpyme:controlpyme|sk_live|sk_test/);
    expect(exampleEnv().POSTGRES_PASSWORD).toBeUndefined();
  });

  it("treats postgres password as a secret reference, not a credential", () => {
    const config = parseRuntimeConfig({
      ...validLocal,
      POSTGRES_HOST: "127.0.0.1",
      POSTGRES_PORT: "5432",
      POSTGRES_DB: "controlpyme",
      POSTGRES_USER: "controlpyme",
      POSTGRES_PASSWORD_SECRET_REF: "local/dev-postgres-password",
    });
    expect(config.postgres?.password.kind).toBe("secret-reference");
    expect(config.postgres?.password.id).toBe("local/dev-postgres-password");
    expect(config.postgres?.password.destination).toBe("aws-secrets-manager");
    expect(Object.values(config.postgres ?? {})).not.toContain("controlpyme-secret");
  });

  it("does not load financial configuration from env keys", () => {
    const config = parseRuntimeConfig({
      ...validLocal,
      FINANCIAL_VAT_RATE: "21",
      COMMISSION_PERCENT: "10",
    });
    expect(config.financial).toEqual({ loaded: false });
    expect(config).not.toHaveProperty("vat");
  });

  it("fails closed when APP_ENV is missing", () => {
    expect(() => parseRuntimeConfig({ SERVICE_NAME: "controlpyme-local" })).toThrow(
      ConfigValidationError,
    );
  });

  it("fails closed when SERVICE_NAME is missing", () => {
    expect(() => parseRuntimeConfig({ APP_ENV: "local" })).toThrow(ConfigValidationError);
  });

  it("fails closed for an invalid environment name", () => {
    expect(() => parseRuntimeConfig({ APP_ENV: "dev", SERVICE_NAME: "controlpyme-local" })).toThrow(
      ConfigValidationError,
    );
  });

  it("fails closed for an invalid postgres port", () => {
    expect(() =>
      parseRuntimeConfig({
        ...validLocal,
        POSTGRES_HOST: "127.0.0.1",
        POSTGRES_PORT: "not-a-port",
        POSTGRES_DB: "controlpyme",
        POSTGRES_USER: "controlpyme",
        POSTGRES_PASSWORD_SECRET_REF: "local/dev-postgres-password",
      }),
    ).toThrow(/POSTGRES_PORT/);
  });

  it("fails closed when a secret value is supplied instead of a reference", () => {
    expect(() =>
      parseRuntimeConfig({
        ...validLocal,
        POSTGRES_PASSWORD: "super-secret",
      }),
    ).toThrow(/POSTGRES_PASSWORD is not accepted/);
  });

  it("accepts WorkOS coordinates only as a secret reference", () => {
    const config = parseRuntimeConfig({
      ...validLocal,
      WORKOS_CLIENT_ID: "client_local",
      WORKOS_REDIRECT_URI: "https://app.example/auth/callback",
      WORKOS_API_KEY_SECRET_REF: "local/dev-workos-api-key",
    });
    expect(config.workos?.apiKey.kind).toBe("secret-reference");
    expect(config.workos?.apiKey.destination).toBe("aws-secrets-manager");
    expect(JSON.stringify(config)).not.toContain("sk_live");
  });

  it("fails closed when WorkOS config is partial or the API key is a raw value", () => {
    expect(() =>
      parseRuntimeConfig({
        ...validLocal,
        WORKOS_CLIENT_ID: "client_local",
      }),
    ).toThrow(/WORKOS_CLIENT_ID, WORKOS_REDIRECT_URI and WORKOS_API_KEY_SECRET_REF/);
    expect(() =>
      parseRuntimeConfig({
        ...validLocal,
        WORKOS_CLIENT_ID: "client_local",
        WORKOS_REDIRECT_URI: "not-a-url",
        WORKOS_API_KEY_SECRET_REF: "local/dev-workos-api-key",
      }),
    ).toThrow(/WORKOS_REDIRECT_URI/);
    expect(() =>
      parseRuntimeConfig({
        ...validLocal,
        WORKOS_API_KEY: "sk_test_secret",
      }),
    ).toThrow(/WORKOS_API_KEY is not accepted/);
  });

  it("fails closed when REDIS_URL is supplied", () => {
    expect(() =>
      parseRuntimeConfig({
        ...validLocal,
        REDIS_URL: "redis://localhost:6379/0",
      }),
    ).toThrow(/REDIS_URL is not accepted/);
  });

  it("accepts HTTP_PORT 0 for ephemeral test listeners", () => {
    const config = parseRuntimeConfig({
      ...validLocal,
      HTTP_HOST: "127.0.0.1",
      HTTP_PORT: "0",
    });
    expect(config.http).toEqual({ host: "127.0.0.1", port: 0 });
  });

  it("enables local dev auth only for APP_ENV=local and the string true", () => {
    expect(parseRuntimeConfig({ ...validLocal, CPY_LOCAL_DEV_AUTH: "true" }).localDevAuth).toBe(
      true,
    );
    expect(parseRuntimeConfig({ ...validLocal, CPY_LOCAL_DEV_AUTH: "false" }).localDevAuth).toBe(
      false,
    );
    for (const APP_ENV of ["test", "staging", "production"] as const) {
      expect(() =>
        parseRuntimeConfig({
          APP_ENV,
          SERVICE_NAME: "cpy-api",
          CPY_LOCAL_DEV_AUTH: "true",
        }),
      ).toThrow(/CPY_LOCAL_DEV_AUTH=true is refused outside APP_ENV=local/);
    }
  });

  it("refuses to strip or resolve secret values outside APP_ENV=local", async () => {
    expect(() =>
      configEnvWithoutSecretValues({ APP_ENV: "production", POSTGRES_PASSWORD: "replace-me" }),
    ).toThrow(/outside APP_ENV=local/);
    const stripped = configEnvWithoutSecretValues({
      APP_ENV: "local",
      POSTGRES_PASSWORD: "replace-me",
      SERVICE_NAME: "cpy-api",
    });
    expect(stripped.POSTGRES_PASSWORD).toBeUndefined();
    expect(stripped.SERVICE_NAME).toBe("cpy-api");
    const resolver = createLocalSecretResolver({
      APP_ENV: "staging",
      POSTGRES_PASSWORD: "replace-me",
      POSTGRES_PASSWORD_SECRET_REF: "local/dev-postgres-password",
    });
    await expect(resolver(createSecretReference("local/dev-postgres-password"))).rejects.toThrow(
      /refused outside APP_ENV=local/,
    );
    await expect(
      createLocalSecretResolver({ APP_ENV: "local" })(
        createSecretReference("local/dev-postgres-password"),
      ),
    ).rejects.toThrow(/local secret is unset/);
  });

  it("resolves staging and production secrets from env or a mounted file", async () => {
    const secret = "replace-me";
    const unread = () => {
      throw new Error("file reader was not needed");
    };
    const resolver = createMountedSecretResolver(
      {
        APP_ENV: "production",
        POSTGRES_PASSWORD_SECRET_REF: "production/postgres-password",
        POSTGRES_PASSWORD: secret,
        "CPY_SECRET_production__workos-api-key": "workos-value",
        "CPY_SECRET_production__from-file_FILE": "/run/secrets/from-file",
      },
      unread,
    );
    await expect(resolver(createSecretReference("production/postgres-password"))).resolves.toBe(
      secret,
    );
    await expect(resolver(createSecretReference("production/workos-api-key"))).resolves.toBe(
      "workos-value",
    );
    await expect(
      createMountedSecretResolver(
        {
          APP_ENV: "staging",
          CPY_SECRET_staging__blob_FILE: "/run/secrets/blob",
        },
        () => `  ${secret}\n`,
      )(createSecretReference("staging/blob")),
    ).resolves.toBe(secret);
    await expect(
      createMountedSecretResolver(
        { APP_ENV: "production", CPY_SECRET_production__missing_FILE: "/missing" },
        () => {
          throw new Error(`ENOENT super-secret ${secret}`);
        },
      )(createSecretReference("production/missing")),
    ).rejects.toThrow(/^mounted secret file cannot be read$/);
    await expect(
      createMountedSecretResolver(
        { APP_ENV: "local", POSTGRES_PASSWORD: secret },
        unread,
      )(createSecretReference("production/postgres-password")),
    ).rejects.toThrow(/refused outside staging and production/);
    await expect(resolver(createSecretReference("production/absent"))).rejects.toThrow(
      /mounted secret is unset/,
    );
    await expect(
      createMountedSecretResolver(
        {
          APP_ENV: "production",
          POSTGRES_PASSWORD_SECRET_REF: "production/postgres-password",
          POSTGRES_PASSWORD_FILE: "/run/secrets/db",
          WORKOS_API_KEY_SECRET_REF: "production/workos-api-key",
          WORKOS_API_KEY: "workos-direct",
        },
        () => "from-file",
      )(createSecretReference("production/postgres-password")),
    ).resolves.toBe("from-file");
    await expect(
      createMountedSecretResolver(
        {
          APP_ENV: "production",
          WORKOS_API_KEY_SECRET_REF: "production/workos-api-key",
          WORKOS_API_KEY: "workos-direct",
        },
        unread,
      )(createSecretReference("production/workos-api-key")),
    ).resolves.toBe("workos-direct");
    await expect(
      createMountedSecretResolver(
        {
          APP_ENV: "production",
          WORKOS_API_KEY_SECRET_REF: "production/workos-api-key",
          WORKOS_API_KEY_FILE: "/run/secrets/workos",
        },
        () => "   ",
      )(createSecretReference("production/workos-api-key")),
    ).rejects.toThrow(/^mounted secret is empty$/);
  });

  it("fails closed for an invalid HTTP port", () => {
    expect(() =>
      parseRuntimeConfig({
        ...validLocal,
        HTTP_PORT: "not-a-port",
      }),
    ).toThrow(/HTTP_PORT/);
  });
});
