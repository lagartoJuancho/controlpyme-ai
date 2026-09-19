import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  CATALOG_GZIP_OPTIONS,
  CATALOG_RELATIVE,
  PROVENANCE_RELATIVE,
  SHA_RELATIVE,
  buildBundleHtml,
  catalogFromHtml,
  decodeAsset,
  deepEqual,
  encodeCatalogAsset,
  fileSha,
  findCatalogAsset,
  loadCatalog,
  parseBundlerHtml,
  readProvenanceSha,
  sha256,
  validateCatalog,
} from "../../scripts/design-system/lib.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function read(relativePath: string): string {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

function asset(body: string | Buffer, compressed = true) {
  const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const payload = compressed ? gzipSync(bytes, CATALOG_GZIP_OPTIONS) : bytes;
  return {
    mime: "text/javascript",
    compressed,
    data: payload.toString("base64"),
  };
}

function htmlFor(manifest: Record<string, unknown>): string {
  return `<html><script type="__bundler/template">\n"<html></html>"\n  </script><script type="__bundler/manifest">\n${JSON.stringify(manifest)}\n  </script></html>`;
}

describe("design system v1.5 source bootstrap", () => {
  const provenance = read(PROVENANCE_RELATIVE);
  const catalogSource = readFileSync(join(repoRoot, CATALOG_RELATIVE));

  it("records the provenance SHA-256", () => {
    const recorded = readProvenanceSha(read(SHA_RELATIVE));
    expect(recorded.hash).toBe(fileSha(join(repoRoot, PROVENANCE_RELATIVE)));
    expect(recorded.hash).toHaveLength(64);
    expect(read("design-system/provenance/README.md")).toContain(recorded.hash);
  });

  it("finds one gzip-compressed catalog asset and keeps source bytes equal", () => {
    const extracted = catalogFromHtml(provenance);
    expect(extracted.catalog.entry.mime).toBe("application/javascript");
    expect(extracted.catalog.entry.compressed).toBe(true);
    expect(extracted.catalog.payload.equals(catalogSource)).toBe(true);
    expect(decodeAsset(extracted.catalog.entry).equals(catalogSource)).toBe(true);
    const recompressed = Buffer.from(encodeCatalogAsset(catalogSource), "base64");
    expect(recompressed.equals(Buffer.from(extracted.catalog.entry.data, "base64"))).toBe(true);
  });

  it("deep-equals the canonical source with the provenance catalog", () => {
    const extracted = catalogFromHtml(provenance);
    expect(deepEqual(loadCatalog(catalogSource), extracted.loaded)).toBe(true);
  });

  it("validates recovered v1.5 invariants without rewriting them", () => {
    const result = validateCatalog(loadCatalog(catalogSource));
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("round-trips the bundle and leaves non-catalog assets unchanged", () => {
    const first = buildBundleHtml(provenance, catalogSource);
    const second = buildBundleHtml(provenance, catalogSource);
    expect(sha256(Buffer.from(first.html))).toBe(sha256(Buffer.from(second.html)));
    const rebuilt = catalogFromHtml(first.html);
    expect(rebuilt.catalog.payload.equals(catalogSource)).toBe(true);
    expect(deepEqual(rebuilt.loaded, loadCatalog(catalogSource))).toBe(true);
    const before = parseBundlerHtml(provenance);
    const catalogId = findCatalogAsset(before.manifest).uuid;
    for (const [uuid, entry] of Object.entries(before.manifest)) {
      if (uuid === catalogId) {
        continue;
      }
      expect(decodeAsset(rebuilt.parsed.manifest[uuid]).equals(decodeAsset(entry))).toBe(true);
    }
  });

  it("fails closed when the catalog assignment is missing or ambiguous", () => {
    expect(() => loadCatalog("var x = 1;")).toThrow(/window\.DS_CATALOG/);
    expect(() =>
      buildBundleHtml(htmlFor({ a: asset("var x = 1;") }), "window.DS_CATALOG = { meta: {} };"),
    ).toThrow(/CATALOG_EXTRACTION_AMBIGUOUS/);
    const signed = "window.DS_CATALOG = { ok: true };";
    expect(() =>
      findCatalogAsset({
        a: asset(signed),
        b: asset(signed),
      }),
    ).toThrow(/CATALOG_EXTRACTION_AMBIGUOUS/);
    expect(() => parseBundlerHtml("<html></html>")).toThrow(/manifest is missing/);
    expect(() => parseBundlerHtml(`<script type="__bundler/manifest">{}</script>`)).toThrow(
      /template is missing/,
    );
  });

  it("checks catalog syntax with node", () => {
    const result = spawnSync(process.execPath, ["--check", join(repoRoot, CATALOG_RELATIVE)], {
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
  });
});
