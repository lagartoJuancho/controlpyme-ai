#!/usr/bin/env node
import { join } from "node:path";
import {
  compileRuntimePayload,
  repoRoot,
  rewriteInPlaceAndDeploy,
  stageAndDeployPayloads,
} from "./artifacts-lib.mjs";

const inPlace = process.argv.includes("--in-place");
const outFlag = process.argv.indexOf("--out");
const payloadRoot =
  outFlag >= 0 && process.argv[outFlag + 1]
    ? process.argv[outFlag + 1]
    : join(repoRoot, ".artifact-payload");

if (inPlace) {
  compileRuntimePayload();
  rewriteInPlaceAndDeploy(payloadRoot);
} else {
  stageAndDeployPayloads(payloadRoot);
}
