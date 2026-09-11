#!/usr/bin/env node
/**
 * Immutable #19 artifact promotion + staging smoke (no rebuild).
 *
 * Digest semantics (quality/artifacts-policy.json):
 * - releaseAuthority = archiveSha256
 * - imageConfigId / imageManifestDigest = local #19 forensic identity (NOT ECR registry digests)
 * - ECR push of a docker-save archive mints a NEW registry manifest digest
 *
 * Cloud mutation requires CPY_STAGING_ENABLED=true.
 * Errors exposed to logs use stable codes only (no env/CLI/token dumps).
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const CANONICAL_ARTIFACT = Object.freeze({
  sourceSha: "e62a0ee779e5d0edb82e2efcbce6142608f80c2f",
  workflowRunId: "34211343482",
  artifactId: "10050028534",
  artifactName: "cpy-artifacts-e62a0ee779e5d0edb82e2efcbce6142608f80c2f",
  repository: "lagartoJuancho/controlpyme-ai",
});

export const ECR_REPOSITORIES = Object.freeze([
  "controlpyme-staging/cpy-api",
  "controlpyme-staging/cpy-worker",
  "controlpyme-staging/cpy-scheduler",
]);

export const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
export const ARCHIVE_SHA_RE = /^[a-f0-9]{64}$/;
export const EXPECTED_HEALTH = Object.freeze({ status: "ok" });
export const SERVICES = Object.freeze(["cpy-api", "cpy-worker", "cpy-scheduler"]);
export const STAGING_CONCURRENCY_GROUP = "controlpyme-staging-sa-east-1";
export const CANONICAL_RESTING_IMAGE_DIGESTS = Object.freeze({
  api: "",
  worker: "",
  scheduler: "",
});

const policyPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../quality/artifacts-policy.json",
);
const artifactsPolicy = JSON.parse(readFileSync(policyPath, "utf8"));
export const RELEASE_AUTHORITY = artifactsPolicy.digestSemantics.releaseAuthority;
if (RELEASE_AUTHORITY !== "archiveSha256") {
  throw new Error("artifacts-policy releaseAuthority must be archiveSha256");
}

export class SafeError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
    this.name = "SafeError";
  }
}

export function assertNoLatest(value) {
  if (String(value).toLowerCase().includes("latest")) {
    throw new SafeError("LATEST_FORBIDDEN");
  }
}

export function assertDigestForm(digest) {
  if (!DIGEST_RE.test(digest)) {
    throw new SafeError("INVALID_DIGEST_FORM");
  }
}

export function assertArchiveSha256(sha) {
  if (!ARCHIVE_SHA_RE.test(sha)) {
    throw new SafeError("ARCHIVE_SHA_INVALID");
  }
}

export function rewriteApiUri(uri) {
  if (uri === "/api") return "/";
  if (uri.startsWith("/api/")) {
    const next = uri.slice(4);
    return next === "" ? "/" : next;
  }
  return uri;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * CloudFront + ECS/ALB need wall-clock time after tofu apply before /api/health is 200.
 * Fail closed after timeout; do not treat a single early 5xx as permanent failure.
 */
export async function waitForApiHealth(domain, env = process.env, fetchImpl = fetch) {
  const timeoutMs = Number(env.STAGING_SMOKE_API_TIMEOUT_MS || 300000);
  const intervalMs = Number(env.STAGING_SMOKE_API_INTERVAL_MS || 10000);
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1) {
    throw new SafeError("API_HEALTH_TIMEOUT_INVALID");
  }
  if (!Number.isFinite(intervalMs) || intervalMs < 1) {
    throw new SafeError("API_HEALTH_INTERVAL_INVALID");
  }
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const apiRes = await fetchImpl(`https://${domain}/api/health`);
    if (apiRes.status === 200) {
      const apiJson = await apiRes.json();
      if (apiJson?.status === EXPECTED_HEALTH.status) {
        return { status: apiRes.status, body: apiJson };
      }
    }
    if (Date.now() >= deadline) {
      throw new SafeError("API_HEALTH_HTTP_FAILED");
    }
    const remaining = deadline - Date.now();
    await sleep(Math.min(intervalMs, remaining));
  }
}

export function canonicalChecksumName(sourceSha = CANONICAL_ARTIFACT.sourceSha) {
  return `SHA256SUMS-${sourceSha}`;
}

export function canonicalManifestName(sourceSha = CANONICAL_ARTIFACT.sourceSha) {
  return `release-manifest-${sourceSha}.json`;
}

/** Deterministic immutable ECR transport tag derived from full archive SHA256. */
export function immutableArchiveTag(archiveSha256) {
  assertArchiveSha256(archiveSha256);
  const tag = `archive-${archiveSha256}`;
  assertNoLatest(tag);
  return tag;
}

export function ecrRegistryHost(accountId = "009293460199", region = "sa-east-1") {
  return `${accountId}.dkr.ecr.${region}.amazonaws.com`;
}

export function listChecksumAuthorityFiles(dir) {
  return readdirSync(dir)
    .filter((f) => f === "SHA256SUMS" || f.startsWith("SHA256SUMS-") || f.endsWith(".SHA256SUMS"))
    .sort();
}

export function resolveChecksumAuthority(dir, sourceSha = CANONICAL_ARTIFACT.sourceSha) {
  const expected = canonicalChecksumName(sourceSha);
  const authorities = listChecksumAuthorityFiles(dir);
  if (!authorities.includes(expected)) {
    if (authorities.length > 0) {
      throw new SafeError("SHA256SUMS_WRONG_AUTHORITY");
    }
    throw new SafeError("SHA256SUMS_MISSING");
  }
  if (authorities.length !== 1) {
    throw new SafeError("SHA256SUMS_AMBIGUOUS");
  }
  return expected;
}

export function resolveOciArtifact(manifest, service) {
  const artifacts = Array.isArray(manifest.artifacts) ? manifest.artifacts : [];
  const matches = artifacts.filter((a) => a && a.name === service);
  if (matches.length === 0) throw new SafeError("OCI_MANIFEST_ARTIFACT_MISSING");
  if (matches.length !== 1) throw new SafeError("OCI_MANIFEST_ARTIFACT_DUPLICATE");
  const artifact = matches[0];
  if (artifact.type !== "oci-image") throw new SafeError("OCI_MANIFEST_TYPE_INVALID");
  if (!artifact.imageManifestDigest) throw new SafeError("OCI_LOCAL_MANIFEST_DIGEST_MISSING");
  assertDigestForm(artifact.imageManifestDigest);
  if (!artifact.imageConfigId) throw new SafeError("OCI_IMAGE_CONFIG_ID_MISSING");
  assertDigestForm(artifact.imageConfigId);
  if (typeof artifact.filename !== "string" || artifact.filename.length === 0) {
    throw new SafeError("OCI_MANIFEST_FILENAME_MISSING");
  }
  if (typeof artifact.sha256 !== "string" || !ARCHIVE_SHA_RE.test(artifact.sha256)) {
    throw new SafeError("OCI_MANIFEST_ARCHIVE_SHA_INVALID");
  }
  assertNoLatest(artifact.filename);
  return artifact;
}

export async function sha256File(path) {
  const hash = createHash("sha256");
  await new Promise((resolve, reject) => {
    const stream = createReadStream(path);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", () => reject(new SafeError("SHA256_READ_FAILED")));
    stream.on("end", resolve);
  });
  return hash.digest("hex");
}

export function sha256Bytes(bytes) {
  return createHash("sha256").update(Buffer.from(bytes)).digest("hex");
}

export function parseSha256Sums(text) {
  const map = new Map();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Linear parsing to avoid CodeQL ReDoS warning on .+ with library input
    if (trimmed.length < 65) throw new SafeError("INVALID_SHA256SUMS_LINE");
    const hash = trimmed.slice(0, 64).toLowerCase();
    for (let i = 0; i < 64; i++) {
      const c = hash[i];
      if (c === undefined || !((c >= "0" && c <= "9") || (c >= "a" && c <= "f"))) {
        throw new SafeError("INVALID_SHA256SUMS_LINE");
      }
    }
    const rest = trimmed.slice(64).trim();
    if (rest.length === 0) throw new SafeError("INVALID_SHA256SUMS_LINE");
    const filename = rest.startsWith("*") ? rest.slice(1).trim() : rest;
    if (filename.length === 0) throw new SafeError("INVALID_SHA256SUMS_LINE");
    map.set(filename, hash);
  }
  return map;
}

export function taskDefinitionFamily(taskDefinitionArn) {
  // Linear parsing to avoid CodeQL ReDoS warning on \d+ with library input
  const s = String(taskDefinitionArn);
  const prefix = "task-definition/";
  const prefixIdx = s.indexOf(prefix);
  if (prefixIdx === -1) return null;
  const start = prefixIdx + prefix.length;
  let end = start;
  while (end < s.length && s[end] !== "/" && s[end] !== ":") {
    end++;
  }
  if (end === start) return null;
  return s.slice(start, end);
}

/**
 * Pure ECS smoke evaluator for current-deployment crash detection.
 */
export function evaluateEcsServiceSmoke({
  service,
  desiredCount,
  runningCount,
  pendingCount,
  taskDefinitionArn,
  runningTaskArn,
  runtimeStartedAt,
  stoppedTasks = [],
}) {
  if (desiredCount !== 1 || runningCount !== 1 || pendingCount !== 0) {
    throw new SafeError(`ECS_SERVICE_COUNTS:${service}`);
  }
  if (!taskDefinitionArn || !runningTaskArn) {
    throw new SafeError(`ECS_SERVICE_IDENTITY_MISSING:${service}`);
  }
  const family = taskDefinitionFamily(taskDefinitionArn);
  if (!family) throw new SafeError(`ECS_TASKDEF_FAMILY_INVALID:${service}`);
  const runtimeStartMs = Date.parse(runtimeStartedAt);
  if (!Number.isFinite(runtimeStartMs)) {
    throw new SafeError("ECS_RUNTIME_START_INVALID");
  }

  const currentFailures = stoppedTasks.filter((task) => {
    const stoppedMs = Date.parse(task.stoppedAt || "");
    if (!Number.isFinite(stoppedMs) || stoppedMs < runtimeStartMs) return false;
    return (task.taskDefinitionArn || "") === taskDefinitionArn;
  });

  if (currentFailures.length > 0) {
    throw new SafeError(`ECS_CURRENT_DEPLOYMENT_FAILURE:${service}`);
  }

  return {
    service,
    desiredCount,
    runningCount,
    pendingCount,
    taskDefinitionArn,
    runningTaskArn,
    stoppedSinceRuntime: currentFailures.length,
    smokeVerdict: "PASS",
  };
}

export function verifyServedWebBytes(expectedIndexSha256, servedBytes) {
  if (!expectedIndexSha256 || !ARCHIVE_SHA_RE.test(expectedIndexSha256)) {
    throw new SafeError("WEB_INDEX_SHA_MISSING");
  }
  const servedIndexSha256 = sha256Bytes(servedBytes);
  const exactMatch = servedIndexSha256 === expectedIndexSha256;
  if (!exactMatch) throw new SafeError("WEB_SMOKE_CONTENT_MISMATCH");
  return { expectedIndexSha256, servedIndexSha256, exactMatch: true };
}

export function assertConfigIdentity(canonical, actual, code) {
  assertDigestForm(canonical);
  assertDigestForm(actual);
  if (canonical !== actual) throw new SafeError(code);
}

/**
 * ECR registry digests are a different namespace from local Buildx imageManifestDigest.
 * Equality between them must never be required.
 */
export function assertEcrMappingValid(entry) {
  if (entry.releaseAuthority !== RELEASE_AUTHORITY) {
    throw new SafeError("RELEASE_AUTHORITY_INVALID");
  }
  assertArchiveSha256(entry.archiveSha256);
  assertDigestForm(entry.canonicalImageConfigId);
  assertDigestForm(entry.loadedImageConfigId);
  assertDigestForm(entry.canonicalLocalImageManifestDigest);
  assertDigestForm(entry.ecrRegistryDigest);
  if (entry.loadedImageConfigId !== entry.canonicalImageConfigId) {
    throw new SafeError("LOADED_IMAGE_CONFIG_MISMATCH");
  }
  if (entry.registryImageConfigId) {
    assertConfigIdentity(
      entry.canonicalImageConfigId,
      entry.registryImageConfigId,
      "REGISTRY_IMAGE_CONFIG_MISMATCH",
    );
  }
  // Explicitly allow ecrRegistryDigest !== canonicalLocalImageManifestDigest.
  if (entry.digestMatch === true) {
    throw new SafeError("INVALID_DIGEST_MATCH_FIELD");
  }
  if (entry.ecrRegistryDigest === entry.canonicalLocalImageManifestDigest) {
    // Not a failure — coincidence is allowed — but callers must not REQUIRE it.
  }
  assertNoLatest(entry.imageRef);
  if (!String(entry.imageRef).includes(`@${entry.ecrRegistryDigest}`)) {
    throw new SafeError("IMAGE_REF_DIGEST_MISMATCH");
  }
}

export function decideEcrPromotionAction(tagExists) {
  return tagExists ? "reuse" : "push";
}

export async function verifyArtifactDirectory(dir) {
  const expectedManifest = canonicalManifestName();
  if (!existsSync(join(dir, expectedManifest))) {
    throw new SafeError("RELEASE_MANIFEST_MISSING");
  }
  const otherManifests = readdirSync(dir).filter(
    (f) => /^release-manifest-.*\.json$/.test(f) && f !== expectedManifest,
  );
  if (otherManifests.length > 0) {
    throw new SafeError("RELEASE_MANIFEST_AMBIGUOUS");
  }

  const sumsName = resolveChecksumAuthority(dir, CANONICAL_ARTIFACT.sourceSha);
  const manifest = JSON.parse(readFileSync(join(dir, expectedManifest), "utf8"));
  const sourceSha = manifest.gitSha || manifest.sourceCommit || manifest.sourceSha;
  if (sourceSha !== CANONICAL_ARTIFACT.sourceSha) {
    throw new SafeError("MANIFEST_SOURCE_SHA_MISMATCH");
  }

  const sums = parseSha256Sums(readFileSync(join(dir, sumsName), "utf8"));
  for (const [file, expected] of sums.entries()) {
    const full = join(dir, file);
    if (!existsSync(full) || !statSync(full).isFile()) {
      throw new SafeError("HASHED_FILE_MISSING");
    }
    const actual = await sha256File(full);
    if (actual !== expected) {
      throw new SafeError("SHA256_MISMATCH");
    }
  }

  const ociArtifacts = {};
  for (const name of SERVICES) {
    const artifact = resolveOciArtifact(manifest, name);
    const full = join(dir, artifact.filename);
    if (!existsSync(full) || !statSync(full).isFile()) {
      throw new SafeError("OCI_ARCHIVE_MISSING");
    }
    const archiveSha = await sha256File(full);
    if (archiveSha !== artifact.sha256) {
      throw new SafeError("OCI_ARCHIVE_SHA_MISMATCH");
    }
    if (sums.get(artifact.filename) !== artifact.sha256) {
      throw new SafeError("OCI_ARCHIVE_SUMS_MISMATCH");
    }
    ociArtifacts[name] = artifact;
  }

  const web = (manifest.artifacts || []).find((a) => a && a.type === "static-web");
  if (!web || typeof web.filename !== "string") {
    throw new SafeError("WEB_ARCHIVE_MISSING");
  }
  const webPath = join(dir, web.filename);
  if (!existsSync(webPath) || !statSync(webPath).isFile()) {
    throw new SafeError("WEB_ARCHIVE_MISSING");
  }

  return {
    manifest,
    sums: Object.fromEntries(sums),
    manifestName: expectedManifest,
    sumsName,
    webArchive: web.filename,
    ociArtifacts,
    releaseAuthority: RELEASE_AUTHORITY,
  };
}

export function buildEcrImageRef(accountId, region, service, ecrRegistryDigest) {
  assertDigestForm(ecrRegistryDigest);
  assertNoLatest(ecrRegistryDigest);
  const repo = `controlpyme-staging/${service}`;
  if (!ECR_REPOSITORIES.includes(repo)) {
    throw new SafeError("UNEXPECTED_ECR_REPOSITORY");
  }
  return `${accountId}.dkr.ecr.${region}.amazonaws.com/${repo}@${ecrRegistryDigest}`;
}

export function stagingEnabled(env = process.env) {
  return env.CPY_STAGING_ENABLED === "true";
}

export function requireStagingEnabled(env = process.env) {
  if (!stagingEnabled(env)) {
    throw new SafeError("STAGING_DISABLED");
  }
}

function runQuiet(cmd, args) {
  const result = spawnSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    throw new SafeError(`COMMAND_FAILED:${cmd}`);
  }
  return result.stdout.trim();
}

/**
 * Authenticate Docker to private ECR. Password is passed only via stdin and never logged.
 */
export function loginDockerToEcr({
  accountId = "009293460199",
  region = "sa-east-1",
  getLoginPassword = defaultGetEcrLoginPassword,
  dockerLogin = defaultDockerLogin,
} = {}) {
  const host = ecrRegistryHost(accountId, region);
  const password = getLoginPassword(region);
  if (typeof password !== "string" || password.length === 0) {
    throw new SafeError("ECR_LOGIN_PASSWORD_EMPTY");
  }
  try {
    dockerLogin(host, password);
  } finally {
    // Best-effort: drop reference; do not echo.
  }
  return { host, authenticated: true };
}

function defaultGetEcrLoginPassword(region) {
  const result = spawnSync("aws", ["ecr", "get-login-password", "--region", region], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    throw new SafeError("ECR_LOGIN_PASSWORD_FAILED");
  }
  return result.stdout.trim();
}

function defaultDockerLogin(host, password) {
  const result = spawnSync("docker", ["login", "--username", "AWS", "--password-stdin", host], {
    input: password,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    throw new SafeError("ECR_DOCKER_LOGIN_FAILED");
  }
}

export function describeEcrTag(repositoryName, tag, region, runAws = runQuiet) {
  try {
    const digest = runAws("aws", [
      "ecr",
      "describe-images",
      "--repository-name",
      repositoryName,
      "--image-ids",
      `imageTag=${tag}`,
      "--query",
      "imageDetails[0].imageDigest",
      "--output",
      "text",
      "--region",
      region,
    ]);
    if (!digest || digest === "None") return { exists: false };
    assertDigestForm(digest);
    return { exists: true, digest };
  } catch (e) {
    if (e instanceof SafeError && String(e.code).startsWith("COMMAND_FAILED:")) {
      return { exists: false };
    }
    throw e;
  }
}

export function inspectDockerImageConfigId(imageRef, runDocker = runQuiet) {
  const id = runDocker("docker", ["image", "inspect", "--format", "{{.Id}}", imageRef]);
  const normalized = id.startsWith("sha256:") ? id : `sha256:${id}`;
  assertDigestForm(normalized);
  return normalized;
}

/**
 * Promote one verified OCI archive mapping to ECR without rebuild.
 * Tag is archive-<fullArchiveSha256> (immutable). Reuse existing tag when present.
 */
export function promoteVerifiedImageToEcr({
  service,
  artifact,
  archiveSha256,
  localImageRef,
  accountId,
  region,
  deps,
}) {
  assertArchiveSha256(archiveSha256);
  if (archiveSha256 !== artifact.sha256) {
    throw new SafeError("OCI_ARCHIVE_SHA_MISMATCH");
  }
  const canonicalImageConfigId = artifact.imageConfigId;
  const canonicalLocalImageManifestDigest = artifact.imageManifestDigest;
  assertDigestForm(canonicalImageConfigId);
  assertDigestForm(canonicalLocalImageManifestDigest);

  const loadedImageConfigId = deps.inspectLocalConfigId(localImageRef);
  assertConfigIdentity(canonicalImageConfigId, loadedImageConfigId, "LOADED_IMAGE_CONFIG_MISMATCH");

  const repositoryName = `controlpyme-staging/${service}`;
  const tag = immutableArchiveTag(archiveSha256);
  const existing = deps.describeTag(repositoryName, tag);
  const action = decideEcrPromotionAction(existing.exists);

  let ecrRegistryDigest;
  if (action === "push") {
    deps.pushImage(localImageRef, repositoryName, tag);
    const after = deps.describeTag(repositoryName, tag);
    if (!after.exists) throw new SafeError("ECR_TAG_MISSING_AFTER_PUSH");
    ecrRegistryDigest = after.digest;
  } else {
    ecrRegistryDigest = existing.digest;
  }
  assertDigestForm(ecrRegistryDigest);

  const registryImageConfigId = deps.inspectRegistryConfigId(repositoryName, ecrRegistryDigest);
  assertConfigIdentity(
    canonicalImageConfigId,
    registryImageConfigId,
    "REGISTRY_IMAGE_CONFIG_MISMATCH",
  );

  const imageRef = buildEcrImageRef(accountId, region, service, ecrRegistryDigest);
  const entry = {
    releaseAuthority: RELEASE_AUTHORITY,
    archiveSha256,
    canonicalImageConfigId,
    loadedImageConfigId,
    canonicalLocalImageManifestDigest,
    ecrRegistryDigest,
    registryImageConfigId,
    ecrRepository: repositoryName,
    immutableTag: tag,
    promotionAction: action,
    imageRef,
    // Alias used by readDigestsExports / OpenTofu wiring (ECR registry digest only).
    ecrDigest: ecrRegistryDigest,
  };
  assertEcrMappingValid(entry);
  return entry;
}

function findIndexHtml(rootDir) {
  const candidates = [join(rootDir, "index.html"), join(rootDir, "dist", "index.html")];
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  for (const name of readdirSync(rootDir)) {
    const full = join(rootDir, name);
    if (statSync(full).isDirectory()) {
      const nested = join(full, "index.html");
      if (existsSync(nested)) return nested;
    }
  }
  throw new SafeError("INDEX_HTML_MISSING");
}

function createDefaultEcrDeps(accountId, region) {
  const host = ecrRegistryHost(accountId, region);
  return {
    inspectLocalConfigId: (ref) => inspectDockerImageConfigId(ref),
    describeTag: (repositoryName, tag) => describeEcrTag(repositoryName, tag, region),
    pushImage: (localRef, repositoryName, tag) => {
      const remote = `${host}/${repositoryName}:${tag}`;
      assertNoLatest(remote);
      runQuiet("docker", ["tag", localRef, remote]);
      runQuiet("docker", ["push", remote]);
    },
    inspectRegistryConfigId: (repositoryName, digest) => {
      const remote = `${host}/${repositoryName}@${digest}`;
      runQuiet("docker", ["pull", remote]);
      return inspectDockerImageConfigId(remote);
    },
  };
}

/**
 * Promote verified archives to ECR + S3. Never builds images or web assets.
 * Release authority is archiveSha256; ECR mints a new registry digest.
 */
export async function executePromotion(dir, evidencePath, env = process.env) {
  requireStagingEnabled(env);
  const accountId = env.AWS_ACCOUNT_ID || "009293460199";
  const region = env.AWS_REGION || "sa-east-1";
  const verified = await verifyArtifactDirectory(dir);

  // Authenticate once before any private ECR push/pull.
  loginDockerToEcr({ accountId, region });
  const deps = createDefaultEcrDeps(accountId, region);

  const mappings = {};
  for (const service of SERVICES) {
    const artifact = verified.ociArtifacts[service];
    const archive = join(dir, artifact.filename);
    const archiveSha = await sha256File(archive);
    if (archiveSha !== artifact.sha256) {
      throw new SafeError("OCI_ARCHIVE_SHA_MISMATCH");
    }

    const loadOut = runQuiet("docker", ["load", "-i", archive]);
    // Linear parsing to avoid CodeQL ReDoS warning on .+ with library input
    const prefix1 = "Loaded image: ";
    const prefix2 = "Loaded image ID: ";
    let refStart = -1;
    if (loadOut.includes(prefix1)) {
      refStart = loadOut.indexOf(prefix1) + prefix1.length;
    } else if (loadOut.includes(prefix2)) {
      refStart = loadOut.indexOf(prefix2) + prefix2.length;
    }
    if (refStart === -1) throw new SafeError("DOCKER_LOAD_PARSE_FAILED");
    let refEnd = loadOut.indexOf("\n", refStart);
    if (refEnd === -1) refEnd = loadOut.length;
    const localRef = loadOut.slice(refStart, refEnd).trim();
    if (localRef.length === 0) throw new SafeError("DOCKER_LOAD_PARSE_FAILED");
    assertNoLatest(localRef);

    mappings[service] = promoteVerifiedImageToEcr({
      service,
      artifact,
      archiveSha256: archiveSha,
      localImageRef: localRef,
      accountId,
      region,
      deps,
    });
  }

  const webArchive = join(dir, verified.webArchive);
  const webSha = await sha256File(webArchive);
  const webExtract = join(dir, ".web-extract");
  mkdirSync(webExtract, { recursive: true });
  if (verified.webArchive.endsWith(".zip")) {
    runQuiet("unzip", ["-q", webArchive, "-d", webExtract]);
  } else {
    runQuiet("tar", ["-xzf", webArchive, "-C", webExtract]);
  }

  const indexPath = findIndexHtml(webExtract);
  const indexSha256 = await sha256File(indexPath);

  const webBucket = "controlpyme-009293460199-staging-web";
  runQuiet("aws", [
    "s3",
    "sync",
    `${webExtract}/`,
    `s3://${webBucket}/`,
    "--delete",
    "--region",
    region,
  ]);

  const evidence = {
    canonical: CANONICAL_ARTIFACT,
    releaseAuthority: RELEASE_AUTHORITY,
    promotedAt: new Date().toISOString(),
    awsAccountId: accountId,
    awsRegion: region,
    images: mappings,
    web: {
      archive: verified.webArchive,
      archiveSha256: webSha,
      bucket: webBucket,
      indexSha256,
    },
  };
  writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`);
  return evidence;
}

export function readDigestsExports(evidencePath) {
  const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
  for (const service of SERVICES) {
    assertEcrMappingValid(evidence.images[service]);
  }
  const api = evidence.images["cpy-api"].ecrRegistryDigest;
  const worker = evidence.images["cpy-worker"].ecrRegistryDigest;
  const scheduler = evidence.images["cpy-scheduler"].ecrRegistryDigest;
  return `API_DIGEST=${api}\nWORKER_DIGEST=${worker}\nSCHEDULER_DIGEST=${scheduler}`;
}

function awsJson(args, region) {
  const out = runQuiet("aws", [...args, "--region", region, "--output", "json"]);
  return JSON.parse(out);
}

function requireEnv(env, key, code) {
  const v = env[key];
  if (!v) throw new SafeError(code);
  return v;
}

function listStoppedTasksForService(cluster, service, region) {
  const listed = awsJson(
    [
      "ecs",
      "list-tasks",
      "--cluster",
      cluster,
      "--service-name",
      service,
      "--desired-status",
      "STOPPED",
    ],
    region,
  );
  const arns = listed.taskArns || [];
  if (arns.length === 0) return [];
  const described = awsJson(
    ["ecs", "describe-tasks", "--cluster", cluster, "--tasks", ...arns],
    region,
  );
  return (described.tasks || []).map((task) => ({
    taskArn: task.taskArn,
    taskDefinitionArn: task.taskDefinitionArn,
    stoppedAt: task.stoppedAt,
    stopCode: task.stopCode,
    stoppedReason: undefined,
  }));
}

async function assertServiceStable(cluster, service, region, runtimeStartedAt) {
  runQuiet("aws", [
    "ecs",
    "wait",
    "services-stable",
    "--cluster",
    cluster,
    "--services",
    service,
    "--region",
    region,
  ]);
  const desc = awsJson(
    ["ecs", "describe-services", "--cluster", cluster, "--services", service],
    region,
  );
  const svc = desc.services?.[0];
  if (!svc) throw new SafeError(`ECS_SERVICE_MISSING:${service}`);

  const runningListed = awsJson(
    [
      "ecs",
      "list-tasks",
      "--cluster",
      cluster,
      "--service-name",
      service,
      "--desired-status",
      "RUNNING",
    ],
    region,
  );
  const runningArns = runningListed.taskArns || [];
  if (runningArns.length !== 1) {
    throw new SafeError(`ECS_SERVICE_COUNTS:${service}`);
  }

  const stoppedTasks = listStoppedTasksForService(cluster, service, region);
  return evaluateEcsServiceSmoke({
    service,
    desiredCount: svc.desiredCount,
    runningCount: svc.runningCount,
    pendingCount: svc.pendingCount,
    taskDefinitionArn: svc.taskDefinition,
    runningTaskArn: runningArns[0],
    runtimeStartedAt,
    stoppedTasks,
  });
}

/**
 * Fail-closed technical smoke against live CloudFront / ALB / ECS.
 */
export async function technicalSmoke(evidencePath, env = process.env) {
  requireStagingEnabled(env);
  if (!existsSync(evidencePath)) {
    throw new SafeError("EVIDENCE_MISSING");
  }
  const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
  for (const service of SERVICES) {
    assertEcrMappingValid(evidence.images[service]);
  }

  const domain = requireEnv(env, "STAGING_CLOUDFRONT_DOMAIN", "CLOUDFRONT_DOMAIN_MISSING");
  const cluster = requireEnv(env, "STAGING_ECS_CLUSTER", "ECS_CLUSTER_MISSING");
  const targetGroupArn = requireEnv(env, "STAGING_ALB_TARGET_GROUP_ARN", "ALB_TG_MISSING");
  const runtimeStartedAt = requireEnv(
    env,
    "STAGING_RUNTIME_STARTED_AT",
    "ECS_RUNTIME_START_MISSING",
  );
  const region = env.AWS_REGION || "sa-east-1";
  const startedAt = new Date().toISOString();

  const webRes = await fetch(`https://${domain}/`);
  if (webRes.status < 200 || webRes.status >= 300) {
    throw new SafeError("WEB_SMOKE_HTTP_FAILED");
  }
  const servedBytes = await webRes.arrayBuffer();
  const webCheck = verifyServedWebBytes(evidence.web?.indexSha256, servedBytes);

  if (rewriteApiUri("/api/health") !== "/health") {
    throw new SafeError("API_REWRITE_INVARIANT_BROKEN");
  }
  const api = await waitForApiHealth(domain, env);
  const apiJson = api.body;

  const health = awsJson(
    ["elbv2", "describe-target-health", "--target-group-arn", targetGroupArn],
    region,
  );
  const healthy = (health.TargetHealthDescriptions || []).filter(
    (t) => t.TargetHealth?.State === "healthy",
  );
  if (healthy.length < 1) throw new SafeError("ALB_NO_HEALTHY_TARGETS");

  const apiSvc = await assertServiceStable(cluster, "cpy-api", region, runtimeStartedAt);
  const workerSvc = await assertServiceStable(cluster, "cpy-worker", region, runtimeStartedAt);
  const schedulerSvc = await assertServiceStable(
    cluster,
    "cpy-scheduler",
    region,
    runtimeStartedAt,
  );

  const endedAt = new Date().toISOString();
  return {
    ok: true,
    mode: "live",
    startedAt,
    endedAt,
    runtimeStartedAt,
    cloudfrontDomain: domain,
    web: {
      status: webRes.status,
      expectedIndexSha256: webCheck.expectedIndexSha256,
      servedIndexSha256: webCheck.servedIndexSha256,
      exactMatch: true,
    },
    api: { path: "/api/health", status: api.status, body: apiJson },
    alb: { healthyTargets: healthy.length, targetGroupArn },
    ecs: { api: apiSvc, worker: workerSvc, scheduler: schedulerSvc },
  };
}

export function packageEvidence(parts) {
  const {
    promotionEvidence,
    smokeResult,
    smokeOutcome,
    tofuOutputs,
    teardownResult,
    convergence,
    workflow,
  } = parts;
  return {
    schema: "controlpyme.staging.evidence.v1",
    canonical: CANONICAL_ARTIFACT,
    releaseAuthority: RELEASE_AUTHORITY,
    workflow,
    awsAccountId: "009293460199",
    awsRegion: "sa-east-1",
    promotion: promotionEvidence || null,
    tofuOutputs: tofuOutputs || null,
    smoke: smokeResult || null,
    smokeOutcome,
    teardown: teardownResult || null,
    convergence: convergence || null,
    packagedAt: new Date().toISOString(),
  };
}

async function main() {
  const cmd = process.argv[2];
  try {
    if (cmd === "check-gate") {
      requireStagingEnabled();
      console.log("staging gate: enabled");
      return;
    }
    if (cmd === "verify-dir") {
      const r = await verifyArtifactDirectory(process.argv[3]);
      console.log(
        JSON.stringify({
          ok: true,
          manifest: r.manifestName,
          checksums: r.sumsName,
          releaseAuthority: r.releaseAuthority,
        }),
      );
      return;
    }
    if (cmd === "execute") {
      const dir = process.argv[3];
      const evidence = process.argv[4] || join(dir, "promotion-evidence.json");
      const r = await executePromotion(dir, evidence);
      console.log(
        JSON.stringify({ ok: true, evidencePath: evidence, services: Object.keys(r.images) }),
      );
      return;
    }
    if (cmd === "read-digests") {
      process.stdout.write(`${readDigestsExports(process.argv[3])}\n`);
      return;
    }
    if (cmd === "smoke") {
      const r = await technicalSmoke(process.argv[3]);
      const outPath = process.argv[4];
      if (outPath) writeFileSync(outPath, `${JSON.stringify(r, null, 2)}\n`);
      console.log(JSON.stringify({ ok: true, mode: r.mode }));
      return;
    }
    console.error("USAGE_ERROR");
    process.exit(1);
  } catch (e) {
    const code = e instanceof SafeError ? e.code : "UNEXPECTED_FAILURE";
    console.error(code);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
