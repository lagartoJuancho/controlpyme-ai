#!/usr/bin/env node
import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const directory = process.argv[2];
if (directory === undefined || directory === "") {
  console.error("usage: node scripts/codeql-sarif-gate.mjs <sarif-directory>");
  process.exit(1);
}

const files = globSync("**/*.sarif", { cwd: directory }).sort();
if (files.length === 0) {
  console.error(`CodeQL SARIF gate: no SARIF files under ${directory}`);
  process.exit(1);
}

function locationOf(result) {
  const physical =
    result.locations?.[0]?.physicalLocation ??
    result.relatedLocations?.[0]?.physicalLocation ??
    null;
  const artifact = physical?.artifactLocation?.uri ?? physical?.artifactLocation?.uriBaseId ?? "";
  const startLine = physical?.region?.startLine ?? physical?.contextRegion?.startLine ?? "";
  return { artifact, startLine };
}

const blocking = [];
for (const relativePath of files) {
  const sarif = JSON.parse(readFileSync(resolve(directory, relativePath), "utf8"));
  for (const run of sarif.runs ?? []) {
    for (const result of run.results ?? []) {
      const level = result.level ?? "warning";
      if (level === "error" || level === "warning") {
        const { artifact, startLine } = locationOf(result);
        blocking.push({
          file: relativePath,
          ruleId: result.ruleId ?? "unknown",
          level,
          message: result.message?.text ?? "",
          artifact,
          startLine,
        });
      }
    }
  }
}

if (blocking.length > 0) {
  console.error("CodeQL SARIF gate: blocking findings");
  for (const finding of blocking) {
    const where =
      finding.artifact || finding.startLine
        ? ` @ ${finding.artifact || "?"}:${finding.startLine || "?"}`
        : "";
    console.error(`- [${finding.level}] ${finding.ruleId}${where}: ${finding.message}`);
  }
  process.exit(1);
}

process.stdout.write(`CodeQL SARIF gate: ${files.length} file(s), 0 blocking findings\n`);
