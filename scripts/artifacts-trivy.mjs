#!/usr/bin/env node
import { chmodSync, createWriteStream, existsSync, mkdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  gitSha,
  imageArchiveName,
  loadArtifactsPolicy,
  repoRoot,
  services,
} from "./artifacts-lib.mjs";

const policy = loadArtifactsPolicy();
const sha = gitSha();
const outputDirectory = join(repoRoot, "artifacts/out");
const reportsDirectory = join(outputDirectory, "trivy");

function platformAsset() {
  if (process.platform === "linux" && process.arch === "x64") {
    return { name: "Linux-64bit", checksum: policy.trivy.checksums["linux-x64"] };
  }
  if (process.platform === "darwin" && process.arch === "arm64") {
    return { name: "macOS-ARM64", checksum: policy.trivy.checksums["darwin-arm64"] };
  }
  if (process.platform === "darwin" && process.arch === "x64") {
    return { name: "macOS-64bit", checksum: policy.trivy.checksums["darwin-x64"] };
  }
  throw new Error(`unsupported trivy platform ${process.platform}/${process.arch}`);
}

async function ensureTrivy() {
  const asset = platformAsset();
  const cacheDir = join(homedir(), ".cache", "controlpyme-trivy", policy.trivy.version);
  const binary = join(cacheDir, "trivy");
  if (existsSync(binary)) {
    return binary;
  }
  mkdirSync(cacheDir, { recursive: true });
  const url = `https://github.com/aquasecurity/trivy/releases/download/v${policy.trivy.version}/trivy_${policy.trivy.version}_${asset.name}.tar.gz`;
  const response = await fetch(url);
  if (!response.ok || response.body === null) {
    throw new Error(`failed to download trivy: ${response.status} ${url}`);
  }
  const archivePath = join(cacheDir, "trivy.tar.gz");
  await pipeline(Readable.fromWeb(response.body), createWriteStream(archivePath));
  const actual = createHash("sha256").update(readFileSync(archivePath)).digest("hex");
  if (actual !== asset.checksum) {
    throw new Error(`trivy checksum mismatch: ${actual}`);
  }
  const extract = spawnSync("tar", ["-xzf", archivePath, "-C", cacheDir, "trivy"], {
    encoding: "utf8",
  });
  if (extract.status !== 0) {
    throw new Error(`failed to extract trivy\n${extract.stderr}`);
  }
  chmodSync(binary, 0o755);
  return binary;
}

function docker(args) {
  const result = spawnSync("docker", args, { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`docker ${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
  }
  return result;
}

const trivy = await ensureTrivy();
mkdirSync(reportsDirectory, { recursive: true });
let blocking = 0;

for (const service of services) {
  const tag = `${service}:${sha}`;
  docker(["load", "--input", join(outputDirectory, imageArchiveName(service, sha))]);
  const jsonPath = join(reportsDirectory, `${service}-${sha}.json`);
  const table = spawnSync(
    trivy,
    [
      "image",
      "--format",
      "json",
      "--output",
      jsonPath,
      "--timeout",
      "15m",
      "--severity",
      "UNKNOWN,LOW,MEDIUM,HIGH,CRITICAL",
      tag,
    ],
    { encoding: "utf8", maxBuffer: 50 * 1024 * 1024 },
  );
  if (!existsSync(jsonPath) || (table.status !== 0 && table.status !== 1)) {
    throw new Error(
      `trivy failed for ${tag} (status ${String(table.status)})\n${table.stdout}\n${table.stderr}`,
    );
  }
  const report = JSON.parse(readFileSync(jsonPath, "utf8"));
  const findings = [];
  for (const result of report.Results ?? []) {
    for (const vuln of result.Vulnerabilities ?? []) {
      findings.push({
        severity: vuln.Severity,
        id: vuln.VulnerabilityID,
        pkg: vuln.PkgName,
        installed: vuln.InstalledVersion,
        fixed: vuln.FixedVersion ?? "",
      });
    }
  }
  const blocked = findings.filter((finding) =>
    policy.trivy.blockingSeverities.includes(finding.severity),
  );
  blocking += blocked.length;
  process.stdout.write(
    `${service}: ${findings.length} findings, ${blocked.length} HIGH/CRITICAL\n`,
  );
  for (const finding of findings) {
    process.stdout.write(
      `  [${finding.severity}] ${finding.id} ${finding.pkg}@${finding.installed} fixed=${finding.fixed || "none"}\n`,
    );
  }
  if (blocked.length > 0) {
    process.stderr.write(`trivy gate failed for ${service}\n`);
  }
}

if (blocking > 0) {
  process.exit(1);
}

process.stdout.write(`trivy gate: PASS (0 HIGH/CRITICAL) version=${policy.trivy.version}\n`);
