import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { DIST_RELATIVE, PROVENANCE_SHA256, sha256 } from "./lib.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const node = process.execPath;

function run(script) {
  const result = spawnSync(node, [join(repoRoot, script)], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  if (result.stdout) {
    process.stdout.write(result.stdout);
  }
  if (result.status !== 0) {
    if (result.stderr) {
      process.stderr.write(result.stderr);
    }
    process.exit(result.status ?? 1);
  }
}

run("scripts/design-system/extract-check.mjs");
run("scripts/design-system/validate-v1.5.mjs");
run("scripts/design-system/baseline-check.mjs");
run("scripts/design-system/build-v1.5-bundle.mjs");
const first = sha256(readFileSync(join(repoRoot, DIST_RELATIVE)));
run("scripts/design-system/build-v1.5-bundle.mjs");
const second = sha256(readFileSync(join(repoRoot, DIST_RELATIVE)));
if (first !== second) {
  process.stderr.write(`deterministic regeneration failed\n${first}\n${second}\n`);
  process.exit(1);
}
if (first !== PROVENANCE_SHA256) {
  process.stderr.write(
    `unchanged bootstrap must reproduce provenance SHA\nexpected ${PROVENANCE_SHA256}\nactual   ${first}\n`,
  );
  process.exit(1);
}
run("scripts/design-system/validate-v1.5.mjs");
process.stdout.write(`deterministic ${first}\n`);
