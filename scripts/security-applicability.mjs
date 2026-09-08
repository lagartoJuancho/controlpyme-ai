#!/usr/bin/env node
import { existsSync, globSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

const dockerfiles = globSync("{Dockerfile,**/Dockerfile,**/Dockerfile.*}", {
  cwd: repoRoot,
}).filter((path) => !path.startsWith("node_modules/") && !path.startsWith("docs/"));
const ociHint = globSync("{**/*.tar,**/oci-layout}", { cwd: repoRoot }).filter(
  (path) =>
    !path.startsWith("node_modules/") &&
    !path.startsWith("docs/") &&
    !path.startsWith("artifacts/"),
);
const iacFiles = globSync("infra/**/*.{tf,tofu}", {
  cwd: repoRoot,
}).filter((path) => !path.includes("/.terraform/"));
const infraEntries = existsSync(join(repoRoot, "infra"))
  ? globSync("infra/**/*", { cwd: repoRoot }).filter(
      (path) => !path.includes("/.terraform/") && !path.startsWith("infra/.terraform"),
    )
  : [];
const infraIsPlaceholder =
  infraEntries.length === 0 || infraEntries.every((path) => path === "infra/README.md");

const report = {
  trivy: dockerfiles.length === 0 && ociHint.length === 0 ? "DEFERRED_NO_ARTIFACT" : "ACTIVE",
  iac: infraIsPlaceholder && iacFiles.length === 0 ? "DEFERRED_NO_IAC" : "ACTIVE",
  zap: "DEFERRED_NO_STAGING",
  dockerfiles,
  iacFiles,
};

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);

if (process.argv.includes("--require-current")) {
  if (
    report.trivy !== "ACTIVE" ||
    report.iac !== "ACTIVE" ||
    report.zap !== "DEFERRED_NO_STAGING"
  ) {
    console.error("expected Trivy ACTIVE, IaC ACTIVE, ZAP deferred");
    process.exit(1);
  }
}
