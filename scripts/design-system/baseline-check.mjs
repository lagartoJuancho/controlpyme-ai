import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { CATALOG_RELATIVE, loadCatalog } from "./lib.mjs";
import {
  TRACEABILITY_RELATIVE,
  alignmentErrors,
  parseTraceabilityAlignment,
} from "./baseline-align.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const catalog = loadCatalog(readFileSync(join(repoRoot, CATALOG_RELATIVE)));
let traceability;
try {
  traceability = parseTraceabilityAlignment(
    readFileSync(join(repoRoot, TRACEABILITY_RELATIVE), "utf8"),
  );
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : error}\n`);
  process.exit(1);
}
const errors = alignmentErrors(catalog, traceability);
if (errors.length > 0) {
  process.stderr.write(`${errors.join("\n")}\n`);
  process.exit(1);
}
process.stdout.write("design-system v1.5 baseline alignment PASS\n");
