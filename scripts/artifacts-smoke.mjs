#!/usr/bin/env node
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { gunzipSync } from "node:zlib";
import {
  gitSha,
  imageArchiveName,
  loadArtifactsPolicy,
  repoRoot,
  services,
  webArchiveName,
} from "./artifacts-lib.mjs";

const outputDirectory = join(repoRoot, "artifacts/out");
const sha = gitSha();
const policy = loadArtifactsPolicy();

function dockerIgnore(args) {
  spawnSync("docker", args, { encoding: "utf8" });
}

function docker(args) {
  const result = spawnSync("docker", args, { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`docker ${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
  }
  return result;
}

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function waitForHttp(url, attempts = 40) {
  for (let index = 0; index < attempts; index += 1) {
    try {
      const response = await fetch(url);
      if (response.status < 500) {
        return response;
      }
    } catch {
      await wait(250);
    }
  }
  throw new Error(`timed out waiting for ${url}`);
}

function resolveContainedPath(rootDirectory, relativePath) {
  if (typeof relativePath !== "string" || relativePath.length === 0) {
    throw new Error("empty relative path");
  }
  if (relativePath.includes("\0")) {
    throw new Error("nul byte in path");
  }
  const parts = relativePath.split(/[/\\]/u).filter((part) => part.length > 0 && part !== ".");
  if (parts.some((part) => part === "..")) {
    throw new Error(`path escapes root: ${relativePath}`);
  }
  const root = resolve(rootDirectory);
  const target = resolve(root, ...parts);
  if (target !== root && !target.startsWith(`${root}${sep}`)) {
    throw new Error(`path escapes root: ${relativePath}`);
  }
  return target;
}

function extractTarGz(archivePath, destination) {
  const tar = gunzipSync(readFileSync(archivePath));
  let offset = 0;
  while (offset + 512 <= tar.length) {
    const name = tar
      .subarray(offset, offset + 100)
      .toString("utf8")
      .replace(/\0.*$/u, "");
    if (name.length === 0) {
      break;
    }
    const sizeText = tar
      .subarray(offset + 124, offset + 135)
      .toString("utf8")
      .trim();
    const size = Number.parseInt(sizeText, 8);
    const fileStart = offset + 512;
    const body = tar.subarray(fileStart, fileStart + size);
    const target = resolveContainedPath(destination, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, body);
    offset = fileStart + Math.ceil(size / 512) * 512;
  }
}

function mimeType(filePath) {
  switch (extname(filePath)) {
    case ".html":
      return "text/html; charset=utf-8";
    case ".js":
      return "text/javascript; charset=utf-8";
    case ".css":
      return "text/css; charset=utf-8";
    default:
      return "application/octet-stream";
  }
}

async function smokeWeb() {
  const archivePath = join(outputDirectory, webArchiveName(sha));
  const directory = mkdtempSync(join(tmpdir(), "cpy-web-"));
  extractTarGz(archivePath, directory);
  const index = join(directory, "index.html");
  const html = readFileSync(index, "utf8");
  if (!html.includes('id="root"')) {
    throw new Error("web archive index.html missing expected shell");
  }
  const server = createServer((request, response) => {
    // Smoke only needs GET /. Map to a fixed relative file; do not join raw request.url.
    if (request.url !== "/" && request.url !== "/index.html") {
      response.writeHead(404);
      response.end();
      return;
    }
    const filePath = resolveContainedPath(directory, "index.html");
    try {
      const body = readFileSync(filePath);
      response.writeHead(200, { "content-type": mimeType(filePath) });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (typeof address !== "object" || address === null) {
    throw new Error("web smoke server did not bind");
  }
  const response = await fetch(`http://127.0.0.1:${address.port}/`);
  const body = await response.text();
  server.close();
  rmSync(directory, { recursive: true, force: true });
  if (response.status !== 200 || !body.includes('id="root"')) {
    throw new Error("web extracted-artifact smoke failed");
  }
}

function loadImage(service) {
  const archivePath = join(outputDirectory, imageArchiveName(service, sha));
  docker(["load", "--input", archivePath]);
}

function inspectUser(tag) {
  const result = docker(["image", "inspect", tag, "--format", "{{.Config.User}}"]);
  const user = (result.stdout ?? "").trim();
  if (user === "" || user === "0" || user === "root" || user === "0:0") {
    throw new Error(`${tag} must run as non-root, Config.User=${user}`);
  }
  return user;
}

async function smokeApi(tag) {
  const name = `smoke-cpy-api-${sha.slice(0, 12)}`;
  dockerIgnore(["rm", "-f", name]);
  docker([
    "run",
    "-d",
    "--name",
    name,
    "--platform",
    policy.platform,
    "-p",
    "127.0.0.1::3001",
    "-e",
    "APP_ENV=test",
    "-e",
    "SERVICE_NAME=cpy-api",
    "-e",
    "LOG_LEVEL=info",
    "-e",
    "TELEMETRY_MODE=disabled",
    "-e",
    "ERROR_TRACKING_MODE=disabled",
    "-e",
    "HTTP_HOST=0.0.0.0",
    "-e",
    "HTTP_PORT=3001",
    tag,
  ]);
  try {
    const portResult = docker(["port", name, "3001/tcp"]);
    // Linear parsing to avoid CodeQL ReDoS warning on \d+ with library input
    const stdout = portResult.stdout ?? "";
    const prefix = "127.0.0.1:";
    const prefixIdx = stdout.indexOf(prefix);
    if (prefixIdx === -1) {
      throw new Error(`could not find ${prefix} in port output: ${stdout}`);
    }
    const portStart = prefixIdx + prefix.length;
    let portEnd = portStart;
    while (portEnd < stdout.length && stdout[portEnd] >= "0" && stdout[portEnd] <= "9") {
      portEnd++;
    }
    if (portEnd === portStart) {
      throw new Error(`could not read mapped port: ${stdout}`);
    }
    const portStr = stdout.slice(portStart, portEnd);
    const base = `http://127.0.0.1:${portStr}`;
    const health = await waitForHttp(`${base}/health`);
    const healthBody = await health.json();
    if (health.status !== 200 || healthBody.status !== "ok") {
      throw new Error(`health failed: ${health.status} ${JSON.stringify(healthBody)}`);
    }
    const ready = await fetch(`${base}/ready`);
    const readyBody = await ready.json();
    if (ready.status !== 200 || readyBody.ready !== true) {
      throw new Error(`ready failed: ${ready.status} ${JSON.stringify(readyBody)}`);
    }
  } finally {
    dockerIgnore(["stop", "-t", "10", name]);
    const inspect = spawnSync("docker", ["inspect", name, "--format", "{{.State.ExitCode}}"], {
      encoding: "utf8",
    });
    dockerIgnore(["rm", "-f", name]);
    const exitCode = Number((inspect.stdout ?? "").trim());
    if (inspect.status !== 0 || exitCode !== 0) {
      throw new Error(`cpy-api container exit ${String(inspect.stdout ?? inspect.stderr)}`);
    }
  }
}

async function waitForReadyLog(name, service) {
  for (let index = 0; index < 80; index += 1) {
    const state = docker(["inspect", name, "--format", "{{.State.Running}} {{.State.ExitCode}}"]);
    const [isRunning, exitCode] = (state.stdout ?? "").trim().split(" ");
    if (isRunning !== "true") {
      if (exitCode !== "0" && exitCode !== "") {
        throw new Error(`${service} exited during startup: ${state.stdout}`);
      }
      await wait(250);
      continue;
    }
    const logs = spawnSync("docker", ["logs", name], { encoding: "utf8" });
    const combined = `${logs.stdout ?? ""}${logs.stderr ?? ""}`;
    if (combined.includes("ready")) {
      return;
    }
    await wait(250);
  }
  throw new Error(`${service} was not ready after startup wait`);
}

async function smokeProcess(service, tag) {
  const name = `smoke-${service}-${sha.slice(0, 12)}`;
  dockerIgnore(["rm", "-f", name]);
  docker([
    "run",
    "-d",
    "--name",
    name,
    "--platform",
    policy.platform,
    "-e",
    "APP_ENV=test",
    "-e",
    `SERVICE_NAME=${service}`,
    "-e",
    "LOG_LEVEL=info",
    "-e",
    "TELEMETRY_MODE=disabled",
    "-e",
    "ERROR_TRACKING_MODE=disabled",
    tag,
  ]);
  try {
    await waitForReadyLog(name, service);
  } finally {
    dockerIgnore(["stop", "-t", "10", name]);
    const inspect = spawnSync("docker", ["inspect", name, "--format", "{{.State.ExitCode}}"], {
      encoding: "utf8",
    });
    dockerIgnore(["rm", "-f", name]);
    const exitCode = Number((inspect.stdout ?? "").trim());
    if (inspect.status !== 0 || exitCode !== 0) {
      throw new Error(`${service} container exit ${String(inspect.stdout ?? inspect.stderr)}`);
    }
  }
}

function assertImageHasNoForbiddenPaths(tag) {
  // Distroless has no shell; probe with the image Node entrypoint.
  const probe = `
const fs = require("fs");
const forbidden = [
  "/app/.env",
  "/app/.git",
  "/app/tests",
  "/app/docs",
  "/app/node_modules/typescript",
  "/app/node_modules/vitest",
  "/app/node_modules/tsx",
  "/app/node_modules/prettier",
  "/app/node_modules/turbo",
  "/usr/local/lib/node_modules/npm",
  "/usr/local/lib/node_modules/corepack",
];
for (const path of forbidden) {
  if (fs.existsSync(path)) {
    console.error(path);
    process.exit(1);
  }
}
`;
  const result = docker(["run", "--rm", "--entrypoint", "/nodejs/bin/node", tag, "-e", probe]);
  if (result.status !== 0) {
    throw new Error(`${tag} contains forbidden paths\n${result.stdout}\n${result.stderr}`);
  }
}

loadImage("cpy-api");
loadImage("cpy-worker");
loadImage("cpy-scheduler");

for (const service of services) {
  const tag = `${service}:${sha}`;
  inspectUser(tag);
  assertImageHasNoForbiddenPaths(tag);
}

await smokeApi(`cpy-api:${sha}`);
await smokeProcess("cpy-worker", `cpy-worker:${sha}`);
await smokeProcess("cpy-scheduler", `cpy-scheduler:${sha}`);
await smokeWeb();

process.stdout.write("artifact smoke: PASS\n");
