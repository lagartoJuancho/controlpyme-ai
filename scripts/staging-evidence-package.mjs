#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { packageEvidence } from "./staging-promote.mjs";

function readJson(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

const evidence = packageEvidence({
  promotionEvidence: readJson(".artifact-stage/promote/evidence/promotion.json"),
  smokeResult: readJson(".artifact-stage/promote/evidence/smoke.json"),
  smokeOutcome: existsSync(".artifact-stage/promote/evidence/smoke-outcome.txt")
    ? readFileSync(".artifact-stage/promote/evidence/smoke-outcome.txt", "utf8")
    : `smoke_conclusion=${process.env.SMOKE_OUTCOME || "skipped"}`,
  tofuOutputs: {
    foundation: readJson(".artifact-stage/promote/evidence/foundation-outputs.json"),
    runtime: readJson(".artifact-stage/promote/evidence/runtime-outputs.json"),
    postTeardown: readJson(".artifact-stage/promote/evidence/post-teardown-outputs.json"),
  },
  teardownResult: existsSync(".artifact-stage/promote/evidence/teardown.txt")
    ? readFileSync(".artifact-stage/promote/evidence/teardown.txt", "utf8")
    : "teardown_not_run",
  convergence: readJson(".artifact-stage/promote/evidence/convergence.json"),
  workflow: {
    repository: process.env.GITHUB_REPOSITORY,
    runId: process.env.GITHUB_RUN_ID,
    runAttempt: process.env.GITHUB_RUN_ATTEMPT,
    workflowRef: process.env.GITHUB_WORKFLOW_REF,
    sha: process.env.GITHUB_SHA,
    canonicalSourceSha: process.env.CANONICAL_SOURCE_SHA,
    canonicalRunId: process.env.CANONICAL_RUN_ID,
    canonicalArtifactId: process.env.CANONICAL_ARTIFACT_ID,
    canonicalArtifactName: process.env.CANONICAL_ARTIFACT_NAME,
  },
});

writeFileSync(
  ".artifact-stage/promote/evidence/staging-evidence.json",
  `${JSON.stringify(evidence, null, 2)}\n`,
);
console.log("evidence_packaged");
