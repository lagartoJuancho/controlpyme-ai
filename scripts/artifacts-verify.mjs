#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, resolve, sep } from "node:path";
import { gitSha, parseOciDigest, repoRoot, sha256File } from "./artifacts-lib.mjs";

const directory = process.argv[2] ?? join(repoRoot, "artifacts/out");
const expectedSha = process.argv.includes("--git-sha")
  ? process.argv[process.argv.indexOf("--git-sha") + 1]
  : gitSha();

function fail(message) {
  console.error(`manifest integrity: ${message}`);
  process.exit(1);
}

function resolveArtifactPath(rootDirectory, filename) {
  if (typeof filename !== "string" || filename.length === 0) {
    fail("empty artifact filename");
  }
  if (filename !== basename(filename) || filename.includes("..") || filename.includes("\0")) {
    fail(`artifact filename must be a plain basename: ${filename}`);
  }
  const root = resolve(rootDirectory);
  const path = resolve(root, filename);
  if (path !== root && !path.startsWith(`${root}${sep}`)) {
    fail(`artifact path escapes directory: ${filename}`);
  }
  return path;
}

const files = existsSync(directory) ? readdirSync(directory) : [];
const manifests = files.filter((name) => /^release-manifest-[0-9a-f]{40}\.json$/.test(name)).sort();
if (manifests.length !== 1) {
  fail(`expected exactly one release manifest, found ${manifests.join(",") || "none"}`);
}
const manifestName = manifests[0];
if (manifestName === undefined) {
  fail("missing release manifest");
}
const manifestPath = join(directory, manifestName);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

if (manifest.schemaVersion !== 1) {
  fail(`unsupported schemaVersion ${String(manifest.schemaVersion)}`);
}
if (manifest.gitSha !== expectedSha || manifest.sourceCommit !== expectedSha) {
  fail(`git SHA mismatch: manifest ${manifest.gitSha} expected ${expectedSha}`);
}
if (!/^[0-9a-f]{40}$/.test(manifest.gitSha)) {
  fail("gitSha must be a full 40-character SHA");
}
if (
  typeof manifest.lockfileSha256 !== "string" ||
  !/^[0-9a-f]{64}$/.test(manifest.lockfileSha256)
) {
  fail("lockfileSha256 is missing or malformed");
}
const lockfileSha = sha256File(join(repoRoot, "pnpm-lock.yaml"));
if (manifest.lockfileSha256 !== lockfileSha) {
  fail("lockfile SHA256 does not match pnpm-lock.yaml");
}
if (manifest.platform !== "linux/amd64") {
  fail(`unexpected platform ${String(manifest.platform)}`);
}
if (
  typeof manifest.hostNodeVersion !== "string" ||
  !/^\d+\.\d+\.\d+$/.test(manifest.hostNodeVersion)
) {
  fail("hostNodeVersion is missing or malformed");
}
if (
  typeof manifest.containerNodeVersion !== "string" ||
  !/^\d+\.\d+\.\d+$/.test(manifest.containerNodeVersion)
) {
  fail("containerNodeVersion is missing or malformed");
}

const artifacts = manifest.artifacts;
if (!Array.isArray(artifacts) || artifacts.length !== 4) {
  fail("expected exactly four artifacts");
}

const names = artifacts.map((artifact) => artifact.name).sort();
if (names.join(",") !== "cpy-api,cpy-scheduler,cpy-web,cpy-worker") {
  fail(`unexpected artifact names: ${names.join(",")}`);
}
const uniqueNames = new Set(names);
if (uniqueNames.size !== 4) {
  fail("duplicate artifact names");
}

for (const artifact of artifacts) {
  if (typeof artifact.filename !== "string" || !artifact.filename.includes(expectedSha)) {
    fail(`${artifact.name} filename must include the full git SHA`);
  }
  if (/(?:^|:)(latest|stable|current|prod|staging)(?:$|:)/.test(artifact.filename)) {
    fail(`${artifact.name} filename uses a mutable tag`);
  }
  if (typeof artifact.imageTag === "string") {
    if (/(?:^|:)(latest|stable|current|prod|staging)$/.test(artifact.imageTag)) {
      fail(`${artifact.name} imageTag is mutable`);
    }
    if (!artifact.imageTag.endsWith(`:${expectedSha}`)) {
      fail(`${artifact.name} imageTag must use the full git SHA`);
    }
  }
  const path = resolveArtifactPath(directory, artifact.filename);
  if (!existsSync(path)) {
    fail(`missing artifact file ${artifact.filename}`);
  }
  const actual = sha256File(path);
  if (actual !== artifact.sha256) {
    fail(`${artifact.filename} checksum mismatch`);
  }
  if (artifact.type === "oci-image") {
    if (artifact.ociDigest !== null && parseOciDigest(artifact.ociDigest) === undefined) {
      fail(`${artifact.name} ociDigest is malformed`);
    }
    if (
      typeof artifact.imageConfigId !== "string" ||
      !/^sha256:[0-9a-f]{64}$/.test(artifact.imageConfigId)
    ) {
      fail(`${artifact.name} imageConfigId is malformed`);
    }
    if (
      typeof artifact.baseImageDigest !== "string" ||
      parseOciDigest(artifact.baseImageDigest) === undefined
    ) {
      fail(`${artifact.name} baseImageDigest is malformed`);
    }
  }
  if (artifact.type === "static-web" && artifact.name !== "cpy-web") {
    fail("static-web artifact must be cpy-web");
  }
}

const checksumName = `SHA256SUMS-${expectedSha}`;
const checksumPath = join(directory, checksumName);
if (!existsSync(checksumPath)) {
  fail(`missing ${checksumName}`);
}
const checksumText = readFileSync(checksumPath, "utf8");
if (checksumText !== `${checksumText}`) {
  fail("checksum file read failed");
}
const expectedChecksums = [
  `${sha256File(manifestPath)}  ${manifestName}`,
  ...artifacts.map((artifact) => `${artifact.sha256}  ${artifact.filename}`),
].sort();
const actualChecksums = checksumText
  .trim()
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line.length > 0)
  .sort();
if (actualChecksums.join("\n") !== expectedChecksums.join("\n")) {
  fail("SHA256SUMS does not match manifest artifacts");
}

if (checksumText.includes("latest")) {
  fail("SHA256SUMS contains a mutable tag");
}

process.stdout.write(`manifest integrity: PASS ${manifestName}\n`);
