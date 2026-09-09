import { spawn, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigValidationError } from "@controlpyme/config";
import { startScheduler, type SchedulerRuntime } from "./runtime.js";

const schedulerRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

const localShellEnv = {
  APP_ENV: "local",
  SERVICE_NAME: "controlpyme-scheduler",
  TELEMETRY_MODE: "disabled",
} as const;

describe("scheduler bootstrap", () => {
  let runtime: SchedulerRuntime | undefined;

  afterEach(async () => {
    if (runtime !== undefined) {
      await runtime.shutdown();
      runtime = undefined;
    }
  });

  it("creates a Nest application context without HTTP or agenda semantics", async () => {
    runtime = await startScheduler(localShellEnv);
    expect(runtime.lifecycle.ready).toBe(true);
    expect(runtime.lifecycle.phase).toBe("ready");
    expect(runtime.config.serviceName).toBe("controlpyme-scheduler");
    expect(typeof (runtime.app as { listen?: unknown }).listen).toBe("undefined");
    expect(JSON.stringify(runtime.config)).not.toMatch(/cron|lease|due-work|timezone/i);
  });

  it("starts locally without database or provider credentials", async () => {
    runtime = await startScheduler({
      APP_ENV: "test",
      SERVICE_NAME: "controlpyme-scheduler",
    });
    expect(runtime.config.postgres).toBeUndefined();
    expect(runtime.observability.mode).toBe("disabled");
    expect(runtime.lifecycle.ready).toBe(true);
  });

  it("fails before ready when required config is missing", async () => {
    await expect(startScheduler({ SERVICE_NAME: "controlpyme-scheduler" })).rejects.toBeInstanceOf(
      ConfigValidationError,
    );
    await expect(startScheduler({ APP_ENV: "local" })).rejects.toBeInstanceOf(
      ConfigValidationError,
    );
  });

  it("fails before ready when config is invalid", async () => {
    await expect(
      startScheduler({
        APP_ENV: "dev",
        SERVICE_NAME: "controlpyme-scheduler",
      }),
    ).rejects.toBeInstanceOf(ConfigValidationError);
  });

  it("shuts down cleanly and can start again", async () => {
    runtime = await startScheduler(localShellEnv);
    expect(runtime.lifecycle.ready).toBe(true);
    await runtime.shutdown();
    expect(runtime.lifecycle.ready).toBe(false);
    expect(runtime.lifecycle.phase).toBe("stopped");
    await runtime.shutdown();
    runtime = undefined;

    runtime = await startScheduler(localShellEnv);
    expect(runtime.lifecycle.ready).toBe(true);
    await runtime.shutdown();
    runtime = undefined;
  });
});

describe("scheduler process smoke", () => {
  it("starts, reaches ready, shuts down, and exits 0", () => {
    const result = spawnSync(process.execPath, ["--import", "tsx", "src/smoke.ts"], {
      cwd: schedulerRoot,
      env: {
        ...process.env,
        APP_ENV: "test",
        SERVICE_NAME: "controlpyme-scheduler",
        TELEMETRY_MODE: "disabled",
      },
      encoding: "utf8",
    });
    expect(result.status, result.stderr || result.stdout).toBe(0);
  });

  it("main stays alive until SIGTERM", async () => {
    const child = spawn(process.execPath, ["--import", "tsx", "src/main.ts"], {
      cwd: schedulerRoot,
      env: {
        ...process.env,
        APP_ENV: "test",
        SERVICE_NAME: "controlpyme-scheduler",
        TELEMETRY_MODE: "disabled",
        ERROR_TRACKING_MODE: "disabled",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    await new Promise<void>((resolve, reject) => {
      let stdout = "";
      let timer: ReturnType<typeof setTimeout>;
      const onExit = (code: number | null, signal: NodeJS.Signals | null) => {
        clearTimeout(timer);
        reject(
          new Error(
            `scheduler main exited before ready code=${String(code)} signal=${String(signal)}`,
          ),
        );
      };
      timer = setTimeout(() => {
        child.off("exit", onExit);
        reject(new Error(`scheduler main ready timeout\n${stdout}`));
      }, 30_000);
      child.once("exit", onExit);
      child.stdout?.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
        if (stdout.includes("ready")) {
          clearTimeout(timer);
          child.off("exit", onExit);
          resolve();
        }
      });
    });
    expect(child.exitCode).toBeNull();
    expect(child.killed).toBe(false);

    const exited = new Promise<number | null>((resolve) => {
      child.once("exit", (code) => resolve(code));
    });
    child.kill("SIGTERM");
    const code = await exited;
    expect(code).toBe(0);
  });
});
