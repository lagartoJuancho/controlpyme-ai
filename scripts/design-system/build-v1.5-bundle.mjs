import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { DIST_RELATIVE, PROVENANCE_RELATIVE, CATALOG_RELATIVE, buildBundleHtml } from "./lib.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

const provenance = readFileSync(join(repoRoot, PROVENANCE_RELATIVE));
const catalog = readFileSync(join(repoRoot, CATALOG_RELATIVE));
const built = buildBundleHtml(provenance.toString("utf8"), catalog);
const out = join(repoRoot, DIST_RELATIVE);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, built.html);
process.stdout.write(`${DIST_RELATIVE}\n`);
