#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, resolve, sep } from "node:path";
import {
  gitSha,
  isContentIdentityEquivalent,
  isSha256Digest,
  loadArtifactsPolicy,
  parseOciDigest,
  repoRoot,
  runtimeImageRef,
  sha256File,
} from "./artifacts-lib.mjs";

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

function requireExact(actual, expected, label) {
  if (actual !== expected) {
    fail(`${label} mismatch: manifest ${String(actual)} expected ${String(expected)}`);
  }
}

function requireSha256Hex(value, label) {
  if (typeof value !== "string" || !/^[0-9a-f]{64}$/.test(value)) {
    fail(`${label} is missing or malformed (expected 64 hex chars)`);
  }
}

function requireDigest(value, label) {
  if (!isSha256Digest(value)) {
    fail(`${label} is missing or malformed (expected sha256:<64 hex>)`);
  }
}

const policy = loadArtifactsPolicy();
const expectedRuntimeBase = runtimeImageRef(policy);
const expectedToolchainBase = `${policy.node.imageName}:${policy.node.imageTag}@${policy.node.digest}`;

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

requireExact(manifest.hostNodeVersion, policy.hostNodeVersion, "hostNodeVersion");
requireExact(manifest.containerNodeVersion, policy.containerNodeVersion, "containerNodeVersion");
requireExact(manifest.pnpmVersion, policy.pnpmVersion, "pnpmVersion");
requireExact(manifest.platform, policy.platform, "platform");

const toolchain = manifest.toolchain;
if (toolchain === null || typeof toolchain !== "object" || Array.isArray(toolchain)) {
  fail("toolchain object is missing");
}
requireExact(toolchain.hostNodeVersion, policy.hostNodeVersion, "toolchain.hostNodeVersion");
requireExact(
  toolchain.containerNodeVersion,
  policy.containerNodeVersion,
  "toolchain.containerNodeVersion",
);
requireExact(toolchain.pnpmVersion, policy.pnpmVersion, "toolchain.pnpmVersion");
requireExact(
  toolchain.dockerfileFrontend?.version,
  policy.dockerfileFrontend.version,
  "toolchain.dockerfileFrontend.version",
);
requireExact(
  toolchain.dockerfileFrontend?.digest,
  policy.dockerfileFrontend.digest,
  "toolchain.dockerfileFrontend.digest",
);
requireExact(toolchain.buildxVersion, policy.buildx.version, "toolchain.buildxVersion");
requireExact(toolchain.buildkitVersion, policy.buildkit.version, "toolchain.buildkitVersion");
requireExact(
  toolchain.buildkitImageDigest,
  policy.buildkit.digest,
  "toolchain.buildkitImageDigest",
);
requireExact(toolchain.toolchainBaseImage, expectedToolchainBase, "toolchain.toolchainBaseImage");
requireExact(toolchain.runtimeBaseImage, expectedRuntimeBase, "toolchain.runtimeBaseImage");
requireExact(
  toolchain.runtimeBaseImageDigest,
  policy.runtime.digest,
  "toolchain.runtimeBaseImageDigest",
);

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
    if (!["cpy-api", "cpy-worker", "cpy-scheduler"].includes(artifact.name)) {
      fail(`unexpected OCI artifact name ${artifact.name}`);
    }
    if (artifact.ociDigest !== null && parseOciDigest(artifact.ociDigest) === undefined) {
      fail(`${artifact.name} ociDigest is malformed`);
    }
    requireDigest(artifact.imageConfigId, `${artifact.name} imageConfigId`);
    requireDigest(artifact.imageManifestDigest, `${artifact.name} imageManifestDigest`);
    requireExact(artifact.baseImage, expectedRuntimeBase, `${artifact.name} baseImage`);
    requireExact(
      artifact.baseImageDigest,
      policy.runtime.digest,
      `${artifact.name} baseImageDigest`,
    );
    requireExact(artifact.platform, policy.platform, `${artifact.name} platform`);
  }
  if (artifact.type === "static-web" && artifact.name !== "cpy-web") {
    fail("static-web artifact must be cpy-web");
  }
}

const reproducibility = manifest.reproducibility;
if (reproducibility !== null && typeof reproducibility === "object") {
  const imageRebuild = reproducibility.imageRebuild;
  if (imageRebuild !== null && imageRebuild !== undefined) {
    if (typeof imageRebuild !== "object" || Array.isArray(imageRebuild)) {
      fail("reproducibility.imageRebuild must be an object when present");
    }
    requireExact(imageRebuild.service, "cpy-api", "imageRebuild.service");
    if (imageRebuild.freshNoCache !== true) {
      fail("imageRebuild.freshNoCache must be true");
    }
    if (imageRebuild.canonicalPreserved !== true) {
      fail("imageRebuild.canonicalPreserved must be true");
    }
    requireSha256Hex(imageRebuild.firstArchiveSha256, "imageRebuild.firstArchiveSha256");
    requireSha256Hex(imageRebuild.secondArchiveSha256, "imageRebuild.secondArchiveSha256");
    requireDigest(imageRebuild.firstImageConfigId, "imageRebuild.firstImageConfigId");
    requireDigest(imageRebuild.secondImageConfigId, "imageRebuild.secondImageConfigId");
    requireDigest(imageRebuild.firstImageManifestDigest, "imageRebuild.firstImageManifestDigest");
    requireDigest(imageRebuild.secondImageManifestDigest, "imageRebuild.secondImageManifestDigest");
    for (const key of [
      "archiveByteIdentical",
      "imageConfigIdentical",
      "imageManifestIdentical",
      "contentIdentityEquivalent",
    ]) {
      if (typeof imageRebuild[key] !== "boolean") {
        fail(`imageRebuild.${key} must be a boolean`);
      }
    }
    if (
      typeof imageRebuild.differenceExplanation !== "string" ||
      imageRebuild.differenceExplanation.trim().length === 0
    ) {
      fail("imageRebuild.differenceExplanation must be a non-empty string");
    }

    const expectedArchiveIdentical =
      imageRebuild.firstArchiveSha256 === imageRebuild.secondArchiveSha256;
    const expectedConfigIdentical =
      imageRebuild.firstImageConfigId === imageRebuild.secondImageConfigId;
    const expectedManifestIdentical =
      imageRebuild.firstImageManifestDigest === imageRebuild.secondImageManifestDigest;
    const expectedContentIdentity = isContentIdentityEquivalent(
      {
        imageConfigId: imageRebuild.firstImageConfigId,
        imageManifestDigest: imageRebuild.firstImageManifestDigest,
      },
      {
        imageConfigId: imageRebuild.secondImageConfigId,
        imageManifestDigest: imageRebuild.secondImageManifestDigest,
      },
    );

    if (imageRebuild.archiveByteIdentical !== expectedArchiveIdentical) {
      fail("imageRebuild.archiveByteIdentical is inconsistent with archive SHA values");
    }
    if (imageRebuild.imageConfigIdentical !== expectedConfigIdentical) {
      fail("imageRebuild.imageConfigIdentical is inconsistent with config ID values");
    }
    if (imageRebuild.imageManifestIdentical !== expectedManifestIdentical) {
      fail("imageRebuild.imageManifestIdentical is inconsistent with manifest digest values");
    }
    if (imageRebuild.contentIdentityEquivalent !== expectedContentIdentity) {
      fail("imageRebuild.contentIdentityEquivalent is inconsistent with config/manifest digests");
    }

    const packagingOnlyClaim =
      !expectedArchiveIdentical &&
      expectedContentIdentity &&
      /packaging metadata only/i.test(imageRebuild.differenceExplanation);
    if (
      /packaging metadata only/i.test(imageRebuild.differenceExplanation) &&
      !packagingOnlyClaim
    ) {
      fail(
        "packaging-only explanation requires differing archives with matching valid config IDs and non-null image-manifest digests",
      );
    }
    if (imageRebuild.contentIdentityEquivalent === true && !expectedContentIdentity) {
      fail("contentIdentityEquivalent cannot be true without valid matching digests");
    }

    if (reproducibility.webArchiveByteIdentical !== true) {
      fail("webArchiveByteIdentical must be true when rebuild-check evidence is present");
    }
  }
}

const checksumName = `SHA256SUMS-${expectedSha}`;
const checksumPath = join(directory, checksumName);
if (!existsSync(checksumPath)) {
  fail(`missing ${checksumName}`);
}
const checksumText = readFileSync(checksumPath, "utf8");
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
