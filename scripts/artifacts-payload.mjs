#!/usr/bin/env node
import { join, resolve, sep } from "node:path";
import {
  compileRuntimePayload,
  normalizePayloadForReproducibility,
  repoRoot,
  rewriteInPlaceAndDeploy,
  sourceDateEpoch,
  stageAndDeployPayloads,
} from "./artifacts-lib.mjs";

const inPlace = process.argv.includes("--in-place");
const outFlag = process.argv.indexOf("--out");
const defaultPayloadRoot = join(repoRoot, ".artifact-payload");
const requestedOut =
  outFlag >= 0 && process.argv[outFlag + 1] ? process.argv[outFlag + 1] : defaultPayloadRoot;

function resolvePayloadRoot(candidate) {
  const root = resolve(repoRoot);
  const target = resolve(candidate);
  const allowed = [resolve(root, ".artifact-payload"), "/payload"];
  if (allowed.some((path) => target === path || target.startsWith(`${path}${sep}`))) {
    return target;
  }
  if (target === root || target.startsWith(`${root}${sep}`)) {
    // Host staging path under the repo checkout only.
    return target;
  }
  throw new Error(`payload --out must stay under the repo or /payload, received ${candidate}`);
}

const payloadRoot = resolvePayloadRoot(requestedOut);

if (inPlace) {
  compileRuntimePayload();
  rewriteInPlaceAndDeploy(payloadRoot);
} else {
  stageAndDeployPayloads(payloadRoot);
}

normalizePayloadForReproducibility(payloadRoot, sourceDateEpoch());
