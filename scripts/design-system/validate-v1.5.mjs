import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  CATALOG_RELATIVE,
  DIST_RELATIVE,
  catalogFromHtml,
  deepEqual,
  loadCatalog,
  validateCatalog,
} from "./lib.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const source = readFileSync(join(repoRoot, CATALOG_RELATIVE));
const loaded = loadCatalog(source);
const result = validateCatalog(loaded);
if (!result.ok) {
  process.stderr.write(`${result.errors.join("\n")}\n`);
  process.exit(1);
}

const bundlePath = join(repoRoot, DIST_RELATIVE);
if (existsSync(bundlePath)) {
  const extracted = catalogFromHtml(readFileSync(bundlePath, "utf8"));
  if (!deepEqual(extracted.loaded, loaded)) {
    process.stderr.write("generated catalog differs semantically from canonical source\n");
    process.exit(1);
  }
  const bundleResult = validateCatalog(extracted.loaded);
  if (!bundleResult.ok) {
    process.stderr.write(`${bundleResult.errors.join("\n")}\n`);
    process.exit(1);
  }
}

process.stdout.write("design-system v1.5 catalog valid\n");
