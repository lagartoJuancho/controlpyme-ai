#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertHostNodeMatchesPolicy,
  assertNoMutableReleaseTag,
  buildWebArchive,
  gitSha,
  hostNodeVersion,
  imageArchiveName,
  loadArtifactsPolicy,
  parseOciDigest,
  repoRoot,
  runtimeImageRef,
  services,
  sha256File,
  sourceDateEpoch,
  writeStableJson,
} from "./artifacts-lib.mjs";

const outputDirectory = join(repoRoot, "artifacts/out");
const rebuildEvidenceDirectory = join(outputDirectory, ".rebuild-check");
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

function buildAndSaveImage(service, sha, epoch, policy, options = {}) {
  const tag = options.tag ?? `${service}:${sha}`;
  assertNoMutableReleaseTag(tag);
  const archiveDirectory = options.archiveDirectory ?? outputDirectory;
  mkdirSync(archiveDirectory, { recursive: true });
  const metadataName = options.metadataName ?? `${service}.metadata.json`;
  const metadataPath = join(archiveDirectory, metadataName);
  const args = [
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
    "--provenance=false",
    "--sbom=false",
    "--tag",
    tag,
    "--load",
    "--metadata-file",
    metadataPath,
  ];
  if (options.noCache === true) {
    args.push("--no-cache");
  }
  args.push(".");
  docker(args, { stdio: "inherit" });
  const archiveFile = options.archiveFile ?? imageArchiveName(service, sha);
  const archivePath = join(archiveDirectory, archiveFile);
  docker(["save", "--output", archivePath, tag], { stdio: "inherit" });
  const inspected = inspectImage(tag);
  let imageManifestDigest;
  let imageConfigId = inspected.imageConfigId;
  if (existsSync(metadataPath)) {
    const metadata = JSON.parse(readFileSync(metadataPath, "utf8"));
    imageManifestDigest = parseOciDigest(metadata["containerimage.digest"]);
    const configDigest = parseOciDigest(metadata["containerimage.config.digest"]);
    if (configDigest !== undefined) {
      imageConfigId = configDigest;
    }
  }
  return {
    name: service,
    type: "oci-image",
    filename: archiveFile,
    archivePath,
    sha256: sha256File(archivePath),
    imageTag: tag,
    imageConfigId,
    ociDigest: null,
    imageManifestDigest: imageManifestDigest ?? null,
    user: inspected.user,
    archiveFormat: policy.archiveFormat,
    platform: policy.platform,
    baseImage: runtimeImageRef(policy),
    baseImageDigest: policy.runtime.digest,
  };
}

const policy = loadArtifactsPolicy();
assertHostNodeMatchesPolicy(policy);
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
  if (first === undefined) {
    throw new Error("expected cpy-api canonical artifact before rebuild-check");
  }
  const firstArchivePath = join(outputDirectory, first.filename);
  const firstArchiveShaBefore = sha256File(firstArchivePath);
  rmSync(rebuildEvidenceDirectory, { recursive: true, force: true });
  mkdirSync(rebuildEvidenceDirectory, { recursive: true });
  const second = buildAndSaveImage(services[0], sha, epoch, policy, {
    noCache: true,
    tag: `${services[0]}:${sha}-rebuild-check`,
    archiveDirectory: rebuildEvidenceDirectory,
    archiveFile: imageArchiveName(services[0], sha),
    metadataName: `${services[0]}.rebuild.metadata.json`,
  });
  const firstArchiveShaAfter = sha256File(firstArchivePath);
  if (firstArchiveShaAfter !== firstArchiveShaBefore || firstArchiveShaAfter !== first.sha256) {
    throw new Error("rebuild-check overwrote the canonical first cpy-api archive");
  }
  if (second.archivePath === firstArchivePath) {
    throw new Error("rebuild-check must write a secondary non-promotable archive path");
  }
  imageRebuild = {
    service: services[0],
    freshNoCache: true,
    canonicalPreserved: true,
    comparisonArchiveRelativePath: `.rebuild-check/${second.filename}`,
    comparisonImageTag: second.imageTag,
    firstArchiveSha256: first.sha256,
    secondArchiveSha256: second.sha256,
    firstImageConfigId: first.imageConfigId,
    secondImageConfigId: second.imageConfigId,
    firstImageManifestDigest: first.imageManifestDigest,
    secondImageManifestDigest: second.imageManifestDigest,
    archiveByteIdentical: first.sha256 === second.sha256,
    imageConfigIdentical: first.imageConfigId === second.imageConfigId,
    imageManifestIdentical: first.imageManifestDigest === second.imageManifestDigest,
    differenceExplanation: explainRebuildDifference(first, second),
  };
}

function explainRebuildDifference(first, second) {
  const archiveSame = first.sha256 === second.sha256;
  const configSame = first.imageConfigId === second.imageConfigId;
  const manifestSame = first.imageManifestDigest === second.imageManifestDigest;
  if (archiveSame && configSame && manifestSame) {
    return "byte-identical archives and identical image config/manifest digests";
  }
  if (!archiveSame && configSame && manifestSame) {
    return "docker-save archive bytes differ; image config Id and Buildx image-manifest digest are identical (packaging metadata only)";
  }
  if (!configSame || !manifestSame) {
    return "image config and/or image-manifest digest differ after fresh --no-cache rebuild; investigate payload timestamps (prunedAt/mtimes) or remaining non-deterministic build inputs — not attributed to docker-save alone";
  }
  return "rebuild identities differ";
}

const lockfileSha256 = sha256File(join(repoRoot, "pnpm-lock.yaml"));
const recordedHostNode = hostNodeVersion();
const manifest = {
  schemaVersion: 1,
  gitSha: sha,
  sourceCommit: sha,
  hostNodeVersion: recordedHostNode,
  containerNodeVersion: policy.containerNodeVersion,
  pnpmVersion: policy.pnpmVersion,
  lockfileSha256,
  platform: policy.platform,
  toolchain: {
    hostNodeVersion: recordedHostNode,
    containerNodeVersion: policy.containerNodeVersion,
    pnpmVersion: policy.pnpmVersion,
    dockerfileFrontend: policy.dockerfileFrontend,
    buildxVersion: policy.buildx.version,
    buildkitVersion: policy.buildkit.version,
    buildkitImageDigest: policy.buildkit.digest,
    toolchainBaseImage: `${policy.node.imageName}:${policy.node.imageTag}@${policy.node.digest}`,
    runtimeBaseImage: runtimeImageRef(policy),
    runtimeBaseImageDigest: policy.runtime.digest,
  },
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
      imageManifestDigest: artifact.imageManifestDigest,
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
