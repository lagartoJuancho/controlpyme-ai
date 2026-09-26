#!/usr/bin/env node
import { createHash } from "node:crypto";
import {
  copyFileSync,
  cpSync,
  existsSync,
  lutimesSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

export const services = ["cpy-api", "cpy-worker", "cpy-scheduler"];

const serviceToFilter = {
  "cpy-api": "@controlpyme/api",
  "cpy-worker": "@controlpyme/worker",
  "cpy-scheduler": "@controlpyme/scheduler",
};

const compileProjects = [
  "packages/shared-kernel/tsconfig.json",
  "packages/persistence/tsconfig.json",
  "packages/access/tsconfig.json",
  "packages/config/tsconfig.json",
  "packages/observability/tsconfig.json",
  "apps/api/tsconfig.json",
  "apps/worker/tsconfig.json",
  "apps/scheduler/tsconfig.json",
];

const workspacePackageJsons = [
  "package.json",
  "apps/api/package.json",
  "apps/worker/package.json",
  "apps/scheduler/package.json",
  "apps/web/package.json",
  "packages/access/package.json",
  "packages/config/package.json",
  "packages/observability/package.json",
  "packages/contracts/package.json",
  "packages/persistence/package.json",
  "packages/shared-kernel/package.json",
];

export function loadArtifactsPolicy() {
  return JSON.parse(readFileSync(join(repoRoot, "quality/artifacts-policy.json"), "utf8"));
}

export function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

export function sha256Text(text) {
  return createHash("sha256").update(text).digest("hex");
}

export function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? repoRoot,
    stdio: options.stdio ?? "inherit",
    encoding: "utf8",
    env: options.env ?? process.env,
  });
  if (result.status !== 0) {
    const detail = `${command} ${args.join(" ")}\n${result.stderr ?? ""}`;
    throw new Error(options.errorMessage ?? `command failed (${result.status}): ${detail}`);
  }
  return result;
}

export function gitSha() {
  const fromEnv = process.env.GIT_SHA ?? process.env.GITHUB_SHA;
  if (typeof fromEnv === "string" && /^[0-9a-f]{40}$/.test(fromEnv)) {
    return fromEnv;
  }
  const result = run("git", ["rev-parse", "HEAD"], { stdio: "pipe" });
  const sha = (result.stdout ?? "").trim();
  if (!/^[0-9a-f]{40}$/.test(sha)) {
    throw new Error(`expected full git SHA, received ${sha}`);
  }
  return sha;
}

export function sourceDateEpoch() {
  if (process.env.SOURCE_DATE_EPOCH && /^[0-9]+$/.test(process.env.SOURCE_DATE_EPOCH)) {
    return Number(process.env.SOURCE_DATE_EPOCH);
  }
  const result = run("git", ["log", "-1", "--format=%ct"], { stdio: "pipe" });
  return Number((result.stdout ?? "").trim());
}

export function nodeImageRef(policy = loadArtifactsPolicy()) {
  return `${policy.node.imageName}:${policy.node.imageTag}@${policy.node.digest}`;
}

export function runtimeImageRef(policy = loadArtifactsPolicy()) {
  return `${policy.runtime.imageName}:${policy.runtime.imageTag}@${policy.runtime.digest}`;
}

export function dockerfileFrontendDirective(policy = loadArtifactsPolicy()) {
  const frontend = policy.dockerfileFrontend;
  return `# syntax=${frontend.image}:${frontend.version}@${frontend.digest}`;
}

export function hostNodeVersion() {
  return process.versions.node;
}

export function assertHostNodeMatchesPolicy(policy = loadArtifactsPolicy()) {
  const actual = hostNodeVersion();
  if (actual !== policy.hostNodeVersion) {
    throw new Error(
      `artifact host Node must be exactly ${policy.hostNodeVersion}, received ${actual}`,
    );
  }
}

export function dockerfileFromLine(policy = loadArtifactsPolicy()) {
  return `FROM ${nodeImageRef(policy)}`;
}

export function compileRuntimePayload() {
  for (const distPath of [
    "packages/shared-kernel/dist",
    "packages/persistence/dist",
    "packages/access/dist",
    "packages/config/dist",
    "packages/observability/dist",
    "apps/api/dist",
    "apps/worker/dist",
    "apps/scheduler/dist",
  ]) {
    rmSync(join(repoRoot, distPath), { recursive: true, force: true });
  }
  for (const project of compileProjects) {
    run("pnpm", ["exec", "tsc", "-p", project, "--noEmit", "false", "--declaration", "false"]);
  }
}

function rewritePackageJson(path, kind) {
  const pkg = JSON.parse(readFileSync(path, "utf8"));
  if (kind === "library") {
    pkg.exports = {
      ".": {
        import: "./dist/index.js",
        default: "./dist/index.js",
      },
    };
    pkg.types = "./dist/index.js";
    pkg.files = ["dist"];
    delete pkg.scripts;
  } else {
    pkg.scripts = { start: "node dist/main.js" };
    pkg.files = ["dist"];
  }
  writeFileSync(path, `${JSON.stringify(pkg, null, 2)}\n`);
}

function copyIfExists(from, to) {
  if (!existsSync(from)) {
    throw new Error(`missing ${from}`);
  }
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
}

export function rewriteInPlaceAndDeploy(payloadRoot) {
  rewritePackageJson(join(repoRoot, "packages/shared-kernel/package.json"), "library");
  rewritePackageJson(join(repoRoot, "packages/persistence/package.json"), "library");
  rewritePackageJson(join(repoRoot, "packages/access/package.json"), "library");
  rewritePackageJson(join(repoRoot, "packages/config/package.json"), "library");
  rewritePackageJson(join(repoRoot, "packages/observability/package.json"), "library");
  rewritePackageJson(join(repoRoot, "apps/api/package.json"), "app");
  rewritePackageJson(join(repoRoot, "apps/worker/package.json"), "app");
  rewritePackageJson(join(repoRoot, "apps/scheduler/package.json"), "app");
  mkdirSync(payloadRoot, { recursive: true });
  for (const service of services) {
    const destination = join(payloadRoot, service);
    run("pnpm", [
      "--filter",
      serviceToFilter[service],
      "deploy",
      "--prod",
      "--legacy",
      destination,
    ]);
    if (!existsSync(join(destination, "dist/main.js"))) {
      throw new Error(`${service} payload missing dist/main.js`);
    }
  }
}

export function stageAndDeployPayloads(payloadRoot) {
  compileRuntimePayload();
  const stageRoot = join(repoRoot, ".artifact-stage");
  rmSync(stageRoot, { recursive: true, force: true });
  mkdirSync(stageRoot, { recursive: true });

  copyFileSync(join(repoRoot, "pnpm-lock.yaml"), join(stageRoot, "pnpm-lock.yaml"));
  copyFileSync(join(repoRoot, "pnpm-workspace.yaml"), join(stageRoot, "pnpm-workspace.yaml"));
  copyFileSync(join(repoRoot, "package.json"), join(stageRoot, "package.json"));

  for (const relativePath of workspacePackageJsons) {
    const target = join(stageRoot, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(repoRoot, relativePath), target);
  }

  for (const distPath of [
    "packages/shared-kernel/dist",
    "packages/persistence/dist",
    "packages/access/dist",
    "packages/config/dist",
    "packages/observability/dist",
    "apps/api/dist",
    "apps/worker/dist",
    "apps/scheduler/dist",
  ]) {
    copyIfExists(join(repoRoot, distPath), join(stageRoot, distPath));
  }

  rewritePackageJson(join(stageRoot, "packages/shared-kernel/package.json"), "library");
  rewritePackageJson(join(stageRoot, "packages/persistence/package.json"), "library");
  rewritePackageJson(join(stageRoot, "packages/access/package.json"), "library");
  rewritePackageJson(join(stageRoot, "packages/config/package.json"), "library");
  rewritePackageJson(join(stageRoot, "packages/observability/package.json"), "library");
  rewritePackageJson(join(stageRoot, "apps/api/package.json"), "app");
  rewritePackageJson(join(stageRoot, "apps/worker/package.json"), "app");
  rewritePackageJson(join(stageRoot, "apps/scheduler/package.json"), "app");

  run("pnpm", ["install", "--frozen-lockfile", "--ignore-scripts"], { cwd: stageRoot });

  rmSync(payloadRoot, { recursive: true, force: true });
  mkdirSync(payloadRoot, { recursive: true });
  for (const service of services) {
    const destination = join(payloadRoot, service);
    run(
      "pnpm",
      ["--filter", serviceToFilter[service], "deploy", "--prod", "--legacy", destination],
      {
        cwd: stageRoot,
      },
    );
    const mainJs = join(destination, "dist/main.js");
    if (!existsSync(mainJs)) {
      throw new Error(`${service} payload missing dist/main.js`);
    }
  }
}

function collectFiles(directory) {
  const files = [];
  const walk = (current) => {
    const entries = readdirSync(current, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of entries) {
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        files.push(fullPath);
      }
    }
  };
  walk(directory);
  return files;
}

function tarHeader(name, size, mtime) {
  const header = Buffer.alloc(512, 0);
  const write = (value, offset, length) => {
    Buffer.from(value).copy(header, offset, 0, length);
  };
  write(name, 0, Math.min(name.length, 99));
  write("0000644", 100, 7);
  write("0000000", 108, 7);
  write("0000000", 116, 7);
  write(size.toString(8).padStart(11, "0"), 124, 11);
  write(mtime.toString(8).padStart(11, "0"), 136, 11);
  write("        ", 148, 8);
  write("0", 156, 1);
  write("ustar", 257, 5);
  write("00", 263, 2);
  let checksum = 0;
  for (const byte of header) {
    checksum += byte;
  }
  write(`${checksum.toString(8).padStart(6, "0")}\0 `, 148, 8);
  return header;
}

export function normalizePayloadForReproducibility(payloadRoot, epochSeconds) {
  const epoch = Number(epochSeconds);
  if (!Number.isInteger(epoch) || epoch < 0) {
    throw new Error(`SOURCE_DATE_EPOCH must be a non-negative integer, received ${epochSeconds}`);
  }
  const epochDate = new Date(epoch * 1000);
  const prunedAt = epochDate.toUTCString();

  const rewriteModulesYaml = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const fullPath = join(directory, entry.name);
      if (entry.isDirectory()) {
        rewriteModulesYaml(fullPath);
        continue;
      }
      if (!entry.isFile() || entry.name !== ".modules.yaml") {
        continue;
      }
      const original = readFileSync(fullPath, "utf8");
      const rewritten = original.replace(/"prunedAt"\s*:\s*"[^"]*"/gu, `"prunedAt": "${prunedAt}"`);
      if (rewritten !== original) {
        writeFileSync(fullPath, rewritten);
      }
    }
  };

  const clampMtimes = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const fullPath = join(directory, entry.name);
      if (entry.isDirectory()) {
        clampMtimes(fullPath);
        utimesSync(fullPath, epochDate, epochDate);
        continue;
      }
      if (entry.isSymbolicLink()) {
        lutimesSync(fullPath, epochDate, epochDate);
        continue;
      }
      if (entry.isFile()) {
        utimesSync(fullPath, epochDate, epochDate);
      }
    }
  };

  rewriteModulesYaml(payloadRoot);
  clampMtimes(payloadRoot);
  utimesSync(payloadRoot, epochDate, epochDate);
}

export function writeDeterministicTarGz(sourceDirectory, destination, mtime) {
  const files = collectFiles(sourceDirectory);
  const chunks = [];
  for (const filePath of files) {
    const rel = relative(sourceDirectory, filePath).split(sep).join("/");
    if (rel.length > 99) {
      throw new Error(`web archive entry name exceeds tar ustar 99-character limit: ${rel}`);
    }
    const body = readFileSync(filePath);
    chunks.push(tarHeader(rel, body.length, mtime));
    chunks.push(body);
    const pad = (512 - (body.length % 512)) % 512;
    if (pad > 0) {
      chunks.push(Buffer.alloc(pad, 0));
    }
  }
  chunks.push(Buffer.alloc(1024, 0));
  const tar = Buffer.concat(chunks);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, gzipSync(tar, { level: 9, mtime: 0 }));
}

export function webArchiveName(sha) {
  return `cpy-web-${sha}.tar.gz`;
}

export function imageArchiveName(service, sha) {
  return `${service}-${sha}.tar`;
}

export function buildWebArchive(outputDirectory, sha, mtime) {
  run("pnpm", ["--filter", "@controlpyme/web", "build"], {
    env: { ...process.env, SOURCE_DATE_EPOCH: String(mtime) },
  });
  const dist = join(repoRoot, "apps/web/dist");
  if (!existsSync(join(dist, "index.html"))) {
    throw new Error("web build did not produce apps/web/dist/index.html");
  }
  mkdirSync(outputDirectory, { recursive: true });
  const filename = webArchiveName(sha);
  const destination = join(outputDirectory, filename);
  writeDeterministicTarGz(dist, destination, mtime);
  return { filename, path: destination, sha256: sha256File(destination) };
}

export function stableStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

export function writeStableJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

export function parseOciDigest(value) {
  return typeof value === "string" && /^sha256:[0-9a-f]{64}$/.test(value) ? value : undefined;
}

export function isSha256Digest(value) {
  return parseOciDigest(value) !== undefined;
}

/**
 * Buildx metadata must include a valid local image-manifest digest.
 * This is not a registry digest.
 */
export function requireImageManifestDigest(metadata) {
  if (metadata === null || typeof metadata !== "object" || Array.isArray(metadata)) {
    throw new Error("Buildx metadata missing; cannot resolve containerimage.digest");
  }
  const digest = parseOciDigest(metadata["containerimage.digest"]);
  if (digest === undefined) {
    throw new Error(
      "Buildx metadata missing valid containerimage.digest (expected sha256:<64 hex>); refusing null fallback",
    );
  }
  return digest;
}

/**
 * Content identity is equivalent only when both config IDs and both image-manifest
 * digests are valid non-null sha256 digests and pairwise equal. null === null is false.
 */
export function isContentIdentityEquivalent(first, second) {
  if (!isSha256Digest(first?.imageConfigId) || !isSha256Digest(second?.imageConfigId)) {
    return false;
  }
  if (!isSha256Digest(first?.imageManifestDigest) || !isSha256Digest(second?.imageManifestDigest)) {
    return false;
  }
  return (
    first.imageConfigId === second.imageConfigId &&
    first.imageManifestDigest === second.imageManifestDigest
  );
}

export function explainRebuildDifference(first, second) {
  const archiveSame = first.sha256 === second.sha256;
  const contentEquivalent = isContentIdentityEquivalent(first, second);
  if (archiveSame && contentEquivalent) {
    return "byte-identical archives and identical image config/manifest digests";
  }
  if (!archiveSame && contentEquivalent) {
    return "docker-save archive bytes differ; image config Id and Buildx image-manifest digest are identical (packaging metadata only)";
  }
  if (!contentEquivalent) {
    return "image config and/or image-manifest digest differ after fresh --no-cache rebuild; investigate payload timestamps (prunedAt/mtimes) or remaining non-deterministic build inputs — not attributed to docker-save alone";
  }
  return "rebuild identities differ";
}

export function assertNoMutableReleaseTag(text) {
  const forbidden = text.match(
    /(?:cpy-(?:api|worker|scheduler|web)):(?:latest|stable|current|prod|staging)\b/,
  );
  if (forbidden) {
    throw new Error(`mutable release tag is not allowed: ${forbidden[0]}`);
  }
}

export { posix };
export { relative };
export { statSync };
export { join };
export { readFileSync };
export { writeFileSync };
export { existsSync };
export { mkdirSync };
export { rmSync };
export { readdirSync };
export { copyFileSync };
