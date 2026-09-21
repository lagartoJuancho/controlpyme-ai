import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  CATALOG_RELATIVE,
  PROVENANCE_RELATIVE,
  SHA_RELATIVE,
  catalogFromHtml,
  deepEqual,
  fileSha,
  loadCatalog,
  readProvenanceSha,
} from "./lib.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const provenancePath = join(repoRoot, PROVENANCE_RELATIVE);
const actual = fileSha(provenancePath);
const recorded = readProvenanceSha(readFileSync(join(repoRoot, SHA_RELATIVE), "utf8"));
if (recorded.hash !== actual) {
  process.stderr.write(`provenance SHA mismatch: recorded ${recorded.hash} actual ${actual}\n`);
  process.exit(1);
}

const html = readFileSync(provenancePath, "utf8");
const extracted = catalogFromHtml(html);
const source = readFileSync(join(repoRoot, CATALOG_RELATIVE));
if (!extracted.catalog.payload.equals(source)) {
  process.stderr.write("canonical source bytes differ from provenance catalog asset\n");
  process.exit(1);
}
if (!deepEqual(loadCatalog(source), extracted.loaded)) {
  process.stderr.write("CATALOG_PARITY_FAIL\n");
  process.exit(1);
}

process.stdout.write(`catalog ${extracted.catalog.uuid} parity PASS\n`);
