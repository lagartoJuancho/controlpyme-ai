import { spawn, type ChildProcess } from "node:child_process";
import {
  createServer,
  request as httpRequest,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createNetServer } from "node:net";
import { afterAll, describe, expect, it } from "vitest";
import {
  clearLocalRuntimePassword,
  createPersistenceClient,
  deleteLocalDevPilot,
  resolveHarnessConnectionString,
  seedLocalDatabase,
} from "@controlpyme/persistence";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";
const runtimePassword = "local'pilot";
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");

async function freePort(): Promise<number> {
  const probe = createNetServer();
  await new Promise<void>((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => resolve());
  });
  const address = probe.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  await new Promise<void>((resolve, reject) => {
    probe.close((error) => (error ? reject(error) : resolve()));
  });
  return port;
}

function cookieHeader(setCookie: string[]): string {
  return setCookie
    .map((line) => line.split(";")[0] ?? "")
    .filter((pair) => pair.startsWith("cpy_"))
    .join("; ");
}

async function forward(
  targetPort: number,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const upstream = httpRequest(
    {
      host: "127.0.0.1",
      port: targetPort,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: `127.0.0.1:${targetPort}` },
    },
    (up) => {
      res.writeHead(up.statusCode ?? 502, up.headers);
      up.pipe(res);
    },
  );
  upstream.on("error", () => {
    if (!res.headersSent) {
      res.writeHead(502);
    }
    res.end();
  });
  req.pipe(upstream);
}

describe.runIf(runIntegration)("local dev auth against PostgreSQL 18", () => {
  const client = createPersistenceClient({ connectionString: resolveHarnessConnectionString() });
  const roleSql = readFileSync(
    join(repoRoot, "packages/persistence/runtime-role-setup.sql"),
    "utf8",
  );
  let api: ChildProcess | undefined;
  let apiPort = 0;
  let proxy: ReturnType<typeof createServer> | undefined;

  afterAll(async () => {
    if (api !== undefined && api.exitCode === null && api.signalCode === null) {
      api.kill("SIGTERM");
      await Promise.race([
        new Promise((resolve) => api?.once("exit", resolve)),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
      if (api.exitCode === null && api.signalCode === null) {
        api.kill("SIGKILL");
      }
    }
    await new Promise<void>((resolve) => {
      if (proxy === undefined) {
        resolve();
        return;
      }
      proxy.close(() => resolve());
    });
    await deleteLocalDevPilot(client);
    await clearLocalRuntimePassword(client);
    await client.close();
  }, 20_000);

  async function waitForHealth(port: number, readLog: () => string): Promise<void> {
    const deadline = Date.now() + 15000;
    let last = "";
    while (Date.now() < deadline) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/health`);
        if (response.status === 200) {
          return;
        }
        last = `status ${response.status}`;
      } catch (error) {
        last = error instanceof Error ? error.message : String(error);
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`API did not become healthy: ${last}\n${readLog()}`);
  }

  async function expectSession(base: string, role: "admin" | "seller"): Promise<void> {
    const login = await fetch(`${base}/auth/login?as=${role}`, { redirect: "manual" });
    expect(login.status).toBe(302);
    const cookie = cookieHeader(login.headers.getSetCookie());
    expect(cookie).toContain("cpy_session=");
    const me = await fetch(`${base}/auth/me`, { headers: { cookie } });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({
      role: role === "admin" ? "ADMIN" : "SELLER",
      workspaceId: "10000000-0000-4000-8000-000000000001",
    });
    const dashboard = await fetch(`${base}/dashboard?from=2026-12-01&to=2026-12-09`, {
      headers: { cookie },
    });
    expect(dashboard.status).toBe(200);
  }

  it("logs in through the tsx server and through a forwarding proxy", async () => {
    await seedLocalDatabase(client, runtimePassword, roleSql);
    apiPort = await freePort();
    const proxyPort = await freePort();
    api = spawn(
      join(repoRoot, "apps/api/node_modules/.bin/tsx"),
      ["--tsconfig", "tsconfig.json", "src/main.ts"],
      {
        cwd: join(repoRoot, "apps/api"),
        env: {
          ...process.env,
          APP_ENV: "local",
          SERVICE_NAME: "cpy-api",
          HTTP_HOST: "127.0.0.1",
          HTTP_PORT: String(apiPort),
          CPY_LOCAL_DEV_AUTH: "true",
          POSTGRES_HOST: process.env.POSTGRES_HOST ?? "127.0.0.1",
          POSTGRES_PORT: process.env.POSTGRES_PORT ?? "5432",
          POSTGRES_DB: process.env.POSTGRES_DB ?? "controlpyme",
          POSTGRES_USER: "controlpyme_runtime",
          POSTGRES_PASSWORD: runtimePassword,
          POSTGRES_PASSWORD_SECRET_REF: "local/dev-postgres-password",
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let stderr = "";
    api.stdout?.on("data", () => undefined);
    api.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    await waitForHealth(apiPort, () => stderr);
    expect(stderr).not.toMatch(/cannot be resolved|refused outside/);

    await expectSession(`http://127.0.0.1:${apiPort}`, "admin");
    await expectSession(`http://127.0.0.1:${apiPort}`, "seller");

    proxy = createServer((req, res) => {
      void forward(apiPort, req, res);
    });
    await new Promise<void>((resolve) => proxy?.listen(proxyPort, "127.0.0.1", () => resolve()));
    await expectSession(`http://127.0.0.1:${proxyPort}`, "admin");
    await expectSession(`http://127.0.0.1:${proxyPort}`, "seller");
  }, 60_000);
});
