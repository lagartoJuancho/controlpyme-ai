#!/usr/bin/env node
import { mkdtempSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const gate = join(repoRoot, "scripts/codeql-sarif-gate.mjs");

describe("CodeQL SARIF gate", () => {
  it("fails when SARIF contains a warning or error finding", () => {
    const directory = mkdtempSync(join(tmpdir(), "cpme-sarif-"));
    writeFileSync(
      join(directory, "javascript.sarif"),
      JSON.stringify({
        runs: [
          {
            results: [
              {
                ruleId: "js/example",
                level: "error",
                message: { text: "controlled finding" },
                locations: [
                  {
                    physicalLocation: {
                      artifactLocation: { uri: "scripts/example.js" },
                      region: { startLine: 12 },
                    },
                  },
                ],
              },
            ],
          },
        ],
      }),
      "utf8",
    );
    const result = spawnSync(process.execPath, [gate, directory], {
      encoding: "utf8",
    });
    expect(result.status).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toMatch(/js\/example/);
    expect(`${result.stdout}\n${result.stderr}`).toMatch(/@ scripts\/example\.js:12/);
  });

  it("passes when SARIF has no blocking findings", () => {
    const directory = mkdtempSync(join(tmpdir(), "cpme-sarif-ok-"));
    writeFileSync(
      join(directory, "javascript.sarif"),
      JSON.stringify({ runs: [{ results: [] }] }),
      "utf8",
    );
    const result = spawnSync(process.execPath, [gate, directory], {
      encoding: "utf8",
    });
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  });
});
