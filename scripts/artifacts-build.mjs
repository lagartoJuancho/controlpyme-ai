#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertNoMutableReleaseTag,
  buildWebArchive,
  gitSha,
  imageArchiveName,
  loadArtifactsPolicy,
  nodeImageRef,
  parseOciDigest,
  repoRoot,
  services,
  sha256File,
  sourceDateEpoch,
  writeStableJson,
} from "./artifacts-lib.mjs";

const outputDirectory = join(repoRoot, "artifacts/out");
const rebuildCheck = process.argv.includes("--rebuild-check");

function docker(args, options = {}) {
  const result = spawnSync("docker", args, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: options.stdio ?? "pipe",
  });
  if (result.status !== 0) {
    throw new Error(`docker ${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
  }
  return result;
}

function inspectImage(tag) {
  const result = docker([
    "image",
    "inspect",
    tag,
    "--format",
    "{{.Id}}\t{{.Config.User}}\t{{json .Config.Cmd}}\t{{json .Config.Env}}",
  ]);
  const [imageConfigId, user, cmd, env] = (result.stdout ?? "").trim().split("\t");
  return { imageConfigId, user, cmd, env };
}

function buildAndSaveImage(service, sha, epoch, policy) {
  const tag = `${service}:${sha}`;
  assertNoMutableReleaseTag(tag);
  const metadataPath = join(outputDirectory, `${service}.metadata.json`);
  docker(
    [
      "buildx",
      "build",
      "--platform",
      policy.platform,
      "--file",
      "deploy/Dockerfile",
      "--target",
      service,
      "--build-arg",
      `GIT_SHA=${sha}`,
      "--build-arg",
      `SOURCE_DATE_EPOCH=${String(epoch)}`,
      "--tag",
      tag,
      "--load",
      "--metadata-file",
      metadataPath,
      ".",
    ],
    { stdio: "inherit" },
  );
  const archiveFile = imageArchiveName(service, sha);
  const archivePath = join(outputDirectory, archiveFile);
  docker(["save", "--output", archivePath, tag], { stdio: "inherit" });
  const inspected = inspectImage(tag);
  let builderImageDigest;
  if (existsSync(metadataPath)) {
    const metadata = JSON.parse(readFileSync(metadataPath, "utf8"));
    builderImageDigest = parseOciDigest(metadata["containerimage.digest"]);
  }
  return {
    name: service,
    type: "oci-image",
    filename: archiveFile,
    sha256: sha256File(archivePath),
    imageTag: tag,
    imageConfigId: inspected.imageConfigId,
    ociDigest: null,
    builderImageDigest: builderImageDigest ?? null,
    user: inspected.user,
    archiveFormat: policy.archiveFormat,
    platform: policy.platform,
    baseImage: nodeImageRef(policy),
    baseImageDigest: policy.node.digest,
  };
}

const policy = loadArtifactsPolicy();
const sha = gitSha();
const epoch = sourceDateEpoch();
mkdirSync(outputDirectory, { recursive: true });

assertNoMutableReleaseTag(process.argv.join(" "));

const webFirst = buildWebArchive(outputDirectory, sha, epoch);
let webByteIdentical = true;
if (rebuildCheck) {
  const rebuildDirectory = join(tmpdir(), `cpy-web-rebuild-${sha}`);
  rmSync(rebuildDirectory, { recursive: true, force: true });
  const webSecond = buildWebArchive(rebuildDirectory, sha, epoch);
  webByteIdentical = webSecond.sha256 === webFirst.sha256;
  rmSync(rebuildDirectory, { recursive: true, force: true });
}

const containerArtifacts = services.map((service) =>
  buildAndSaveImage(service, sha, epoch, policy),
);

let imageRebuild;
if (rebuildCheck) {
  const first = containerArtifacts[0];
  const second = buildAndSaveImage(services[0], sha, epoch, policy);
  imageRebuild = {
    service: services[0],
    firstSha256: first.sha256,
    secondSha256: second.sha256,
    byteIdentical: first.sha256 === second.sha256,
  };
  containerArtifacts[0] = second;
}

const lockfileSha256 = sha256File(join(repoRoot, "pnpm-lock.yaml"));
const manifest = {
  schemaVersion: 1,
  gitSha: sha,
  sourceCommit: sha,
  nodeVersion: policy.node.imageTag.replace(/-(?:bookworm-slim|alpine)$/u, ""),
  pnpmVersion: policy.pnpmVersion,
  lockfileSha256,
  platform: policy.platform,
  digestSemantics: policy.digestSemantics,
  reproducibility: {
    webArchiveByteIdentical: webByteIdentical,
    imageRebuild: imageRebuild ?? null,
  },
  artifacts: [
    {
      name: "cpy-web",
      type: "static-web",
      filename: webFirst.filename,
      sha256: webFirst.sha256,
    },
    ...containerArtifacts.map((artifact) => ({
      name: artifact.name,
      type: artifact.type,
      filename: artifact.filename,
      sha256: artifact.sha256,
      imageTag: artifact.imageTag,
      ociDigest: artifact.ociDigest,
      imageConfigId: artifact.imageConfigId,
      builderImageDigest: artifact.builderImageDigest,
      baseImage: artifact.baseImage,
      baseImageDigest: artifact.baseImageDigest,
      archiveFormat: artifact.archiveFormat,
      platform: artifact.platform,
    })),
  ],
};

const manifestName = `release-manifest-${sha}.json`;
const manifestPath = join(outputDirectory, manifestName);
writeStableJson(manifestPath, manifest);

const checksumLines = [
  `${sha256File(manifestPath)}  ${manifestName}`,
  ...manifest.artifacts.map((artifact) => `${artifact.sha256}  ${artifact.filename}`),
].sort();
const checksumsName = `SHA256SUMS-${sha}`;
writeFileSync(join(outputDirectory, checksumsName), `${checksumLines.join("\n")}\n`);

process.stdout.write(
  `${JSON.stringify({ manifest: manifestName, checksums: checksumsName, gitSha: sha }, null, 2)}\n`,
);
