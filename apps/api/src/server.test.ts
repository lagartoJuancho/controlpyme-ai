import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigValidationError, parseRuntimeConfig } from "@controlpyme/config";
import { startObservability } from "@controlpyme/observability";
import { createApiApp, startApi, type ApiRuntime } from "./server.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");

const localShellEnv = {
  APP_ENV: "local",
  SERVICE_NAME: "cpy-api",
  HTTP_PORT: "0",
  TELEMETRY_MODE: "disabled",
} as const;

const testShellEnv = {
  APP_ENV: "test",
  SERVICE_NAME: "cpy-api",
  HTTP_PORT: "0",
  TELEMETRY_MODE: "disabled",
} as const;

function readJson(relativePath: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(repoRoot, relativePath), "utf8")) as Record<string, unknown>;
}

async function jsonOf(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

describe("API bootstrap", () => {
  let runtime: ApiRuntime | undefined;

  afterEach(async () => {
    if (runtime !== undefined) {
      await runtime.shutdown();
      runtime = undefined;
    }
  });

  it("creates a Nest application on the Fastify adapter", async () => {
    const config = parseRuntimeConfig(testShellEnv);
    const observability = startObservability({
      serviceName: config.serviceName,
      environment: config.environment,
      mode: "disabled",
    });
    const app = await createApiApp(config, observability);
    const protocols: string[] = [];
    app
      .getHttpAdapter()
      .getInstance()
      .addHook("onRequest", async (request) => {
        protocols.push(request.protocol);
      });
    await app.init();
    expect(app.getHttpAdapter().getType()).toBe("fastify");
    const forwarded = await app
      .getHttpAdapter()
      .getInstance()
      .inject({
        method: "GET",
        url: "/health",
        headers: { "x-forwarded-proto": "https" },
      });
    expect(forwarded.statusCode).toBe(200);
    expect(protocols).toContain("https");
    await app.close();
    await observability.shutdown();
  });

  it("starts with valid config and shuts down repeatably", async () => {
    runtime = await startApi(testShellEnv);
    expect(runtime.app.getHttpAdapter().getType()).toBe("fastify");
    expect(runtime.config.http.port).toBe(0);
    const firstUrl = runtime.url;
    const health = await fetch(`${firstUrl}/health`);
    expect(health.status).toBe(200);
    await runtime.shutdown();
    runtime = undefined;

    await expect(fetch(`${firstUrl}/health`)).rejects.toThrow();

    runtime = await startApi(testShellEnv);
    const second = await fetch(`${runtime.url}/health`);
    expect(second.status).toBe(200);
    await runtime.shutdown();
    runtime = undefined;
    await expect(fetch(`${firstUrl}/health`)).rejects.toThrow();
  });

  it("fails before listening when required config is missing", async () => {
    await expect(startApi({ SERVICE_NAME: "cpy-api", HTTP_PORT: "0" })).rejects.toBeInstanceOf(
      ConfigValidationError,
    );
    await expect(startApi({ APP_ENV: "local", HTTP_PORT: "0" })).rejects.toBeInstanceOf(
      ConfigValidationError,
    );
  });

  it("fails before listening when config is invalid", async () => {
    await expect(
      startApi({
        APP_ENV: "dev",
        SERVICE_NAME: "cpy-api",
        HTTP_PORT: "0",
      }),
    ).rejects.toBeInstanceOf(ConfigValidationError);
    await expect(
      startApi({
        APP_ENV: "local",
        SERVICE_NAME: "cpy-api",
        HTTP_PORT: "not-a-port",
      }),
    ).rejects.toThrow(/HTTP_PORT/);
  });

  it("starts in test without database or provider credentials", async () => {
    runtime = await startApi({
      APP_ENV: "test",
      SERVICE_NAME: "cpy-api",
      HTTP_PORT: "0",
    });
    expect(runtime.config.postgres).toBeUndefined();
    expect(runtime.config.workos).toBeUndefined();
    expect(runtime.observability.mode).toBe("disabled");
    const health = await fetch(`${runtime.url}/health`);
    expect(health.status).toBe(200);
  });

  it("fails closed outside test when WorkOS or Postgres secrets are missing", async () => {
    await expect(startApi(localShellEnv)).rejects.toThrow(
      /WorkOS configuration is required outside test/,
    );
    await expect(
      startApi({
        APP_ENV: "production",
        SERVICE_NAME: "cpy-api",
        HTTP_PORT: "0",
      }),
    ).rejects.toThrow(/WorkOS configuration is required outside test/);

    const workosEnv = {
      APP_ENV: "local",
      SERVICE_NAME: "cpy-api",
      HTTP_PORT: "0",
      WORKOS_CLIENT_ID: "client_local",
      WORKOS_REDIRECT_URI: "http://127.0.0.1:3001/auth/callback",
      WORKOS_API_KEY_SECRET_REF: "local/dev-workos-api-key",
    };
    await expect(startApi(workosEnv)).rejects.toThrow(/cannot be resolved/);
    await expect(
      startApi(workosEnv, {
        resolveSecret: async () => {
          throw new Error("sk_live_should_not_leak");
        },
      }),
    ).rejects.toThrow(/cannot be resolved/);
    try {
      await startApi(workosEnv, {
        resolveSecret: async () => "resolved-secret-value",
      });
      throw new Error("expected PostgreSQL configuration to fail closed");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toMatch(/PostgreSQL configuration is required outside test/);
      expect((error as Error).message).not.toContain("resolved-secret-value");
      expect((error as Error).message).not.toContain("sk_live");
    }
  });

  it("starts local dev auth without WorkOS and still requires a postgres secret", async () => {
    await expect(
      startApi({
        APP_ENV: "local",
        SERVICE_NAME: "cpy-api",
        HTTP_PORT: "0",
        CPY_LOCAL_DEV_AUTH: "true",
      }),
    ).rejects.toThrow(/PostgreSQL configuration is required outside test/);

    runtime = await startApi(
      {
        APP_ENV: "local",
        SERVICE_NAME: "cpy-api",
        HTTP_PORT: "0",
        CPY_LOCAL_DEV_AUTH: "true",
        POSTGRES_HOST: "127.0.0.1",
        POSTGRES_PORT: "1",
        POSTGRES_DB: "controlpyme",
        POSTGRES_USER: "controlpyme_runtime",
        POSTGRES_PASSWORD_SECRET_REF: "local/dev-postgres-password",
      },
      { resolveSecret: async () => "local-only-password" },
    );
    expect(runtime.config.localDevAuth).toBe(true);
    expect(runtime.config.workos).toBeUndefined();
    const health = await fetch(`${runtime.url}/health`);
    expect(health.status).toBe(200);
    await runtime.shutdown();
    runtime = undefined;
  });

  it("shuts down in-memory telemetry idempotently", async () => {
    runtime = await startApi({
      ...testShellEnv,
      TELEMETRY_MODE: "in-memory",
    });
    expect(runtime.observability.mode).toBe("in-memory");
    await runtime.shutdown();
    await runtime.shutdown();
    await runtime.observability.shutdown();
    runtime = undefined;
  });
});

describe("API HTTP shell", () => {
  let runtime: ApiRuntime | undefined;

  afterEach(async () => {
    if (runtime !== undefined) {
      await runtime.shutdown();
      runtime = undefined;
    }
  });

  it("serves deterministic health and readiness without infrastructure checks", async () => {
    runtime = await startApi(testShellEnv);
    const health = await fetch(`${runtime.url}/health`);
    expect(health.status).toBe(200);
    expect(await jsonOf(health)).toEqual({ status: "ok" });

    const ready = await fetch(`${runtime.url}/ready`);
    expect(ready.status).toBe(200);
    const body = await jsonOf(ready);
    expect(body.ready).toBe(true);
    expect(body.status).toBe("ok");
    expect(JSON.stringify(body)).not.toMatch(/postgres|workspace|tenant|sale|expense|treasury/i);
  });

  it("returns a standard 404 for unknown paths and asks for a session on expenses", async () => {
    runtime = await startApi(testShellEnv);
    for (const path of ["/missing", "/api/v1", "/api/v1/sales", "/treasury"]) {
      const response = await fetch(`${runtime.url}${path}`);
      expect(response.status).toBe(404);
      const body = await jsonOf(response);
      expect(body.statusCode).toBe(404);
      expect(body).not.toHaveProperty("sale");
      expect(body).not.toHaveProperty("workspace_id");
    }
    const expenses = await fetch(`${runtime.url}/expenses`);
    expect(expenses.status).toBe(401);
    expect(await jsonOf(expenses)).not.toHaveProperty("expense");
    const openings = await fetch(`${runtime.url}/treasury/openings`);
    expect(openings.status).toBe(401);
    expect(await jsonOf(openings)).not.toHaveProperty("opening");
  });
});

describe("API runtime authority", () => {
  it("does not declare Express as a platform dependency", () => {
    const pkg = readJson("apps/api/package.json");
    const dependencies = pkg.dependencies as Record<string, string>;
    expect(dependencies["@nestjs/platform-fastify"]).toBe("catalog:");
    expect(dependencies["@nestjs/platform-express"]).toBeUndefined();
    expect(dependencies.express).toBeUndefined();
    expect(dependencies["@nestjs/config"]).toBeUndefined();
    expect(dependencies.dotenv).toBeUndefined();
    expect(dependencies.pg).toBeUndefined();
    expect(dependencies["drizzle-orm"]).toBeUndefined();
  });
});
