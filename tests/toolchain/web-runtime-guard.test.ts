import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  findingsFromWebPackageManifest,
  findingsFromWebSource,
  scanWebRuntimeFiles,
} from "./web-runtime-guard.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const skippedDirNames = new Set(["node_modules", "dist", ".turbo", "coverage"]);

function listWebRuntimeFiles(relativeRoot: string): string[] {
  const absoluteRoot = join(repoRoot, relativeRoot);
  const files: string[] = [];
  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (skippedDirNames.has(entry.name) || entry.name.startsWith(".")) {
          continue;
        }
        walk(join(directory, entry.name));
        continue;
      }
      if (entry.name === "package.json" || /\.(c|m)?[jt]sx?$/.test(entry.name)) {
        files.push(relative(repoRoot, join(directory, entry.name)).replaceAll("\\", "/"));
      }
    }
  };
  walk(absoluteRoot);
  return files.sort();
}

describe("legacy Web runtime guard", () => {
  it("keeps the canonical web package free of Next.js, Clerk, and @controlpyme/shared", () => {
    const files = listWebRuntimeFiles("apps/web").map((path) => ({
      path,
      contents: readFileSync(join(repoRoot, path), "utf8"),
    }));
    expect(files.some((file) => file.path === "apps/web/package.json")).toBe(true);
    expect(scanWebRuntimeFiles(files)).toEqual([]);
  });

  it("detects a controlled Next.js, Clerk, and legacy shared package.json regression", () => {
    const fixture = JSON.parse(
      readFileSync(
        join(repoRoot, "tests/toolchain/fixtures/invalid-web-legacy-runtime/package.json"),
        "utf8",
      ),
    ) as unknown;
    const findings = findingsFromWebPackageManifest(
      "tests/toolchain/fixtures/invalid-web-legacy-runtime/package.json",
      fixture,
    );
    expect(findings.map((finding) => finding.reason).join("\n")).toMatch(/next/);
    expect(findings.map((finding) => finding.reason).join("\n")).toMatch(/@clerk\/nextjs/);
    expect(findings.map((finding) => finding.reason).join("\n")).toMatch(/@controlpyme\/shared/);
  });

  it("detects a controlled Next.js source import regression", () => {
    const findings = findingsFromWebSource(
      "apps/web/src/legacy.ts",
      'import { headers } from "next/headers";\n',
    );
    expect(findings).toEqual([
      {
        file: "apps/web/src/legacy.ts",
        reason: "web source imports retired runtime next/headers",
      },
    ]);
  });
});
