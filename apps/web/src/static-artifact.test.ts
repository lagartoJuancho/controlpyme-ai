/** @vitest-environment node */
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, preview } from "vite";
import { afterAll, describe, expect, it } from "vitest";

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const distIndex = join(webRoot, "dist/index.html");

async function ephemeralPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (typeof address !== "object" || address === null) {
        server.close();
        reject(new Error("ephemeral preview port was not bound"));
        return;
      }
      const port = address.port;
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(port);
      });
    });
  });
}

describe("static SPA artifact", () => {
  let previewServer: Awaited<ReturnType<typeof preview>> | undefined;

  afterAll(async () => {
    await previewServer?.close();
  });

  it("builds static files and serves index.html without a Node app server", async () => {
    await build({
      root: webRoot,
      configFile: join(webRoot, "vite.config.ts"),
      logLevel: "error",
    });
    expect(existsSync(distIndex)).toBe(true);
    const html = readFileSync(distIndex, "utf8");
    expect(html).toContain('id="root"');
    expect(html).not.toMatch(/__NEXT_DATA__/);
    expect(html).not.toMatch(/CLERK/i);

    const port = await ephemeralPort();
    previewServer = await preview({
      root: webRoot,
      configFile: join(webRoot, "vite.config.ts"),
      logLevel: "error",
      preview: {
        host: "127.0.0.1",
        port,
        strictPort: true,
      },
    });
    const url = previewServer.resolvedUrls?.local[0];
    expect(url).toBeTruthy();
    const response = await fetch(url ?? "");
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toContain('id="root"');
    expect(body).toMatch(/\.js/);
  });
});
