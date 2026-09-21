import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  CATALOG_GZIP_OPTIONS,
  CATALOG_GZIP_OS_BYTE,
  CATALOG_RELATIVE,
  PROVENANCE_RELATIVE,
  PROVENANCE_SHA256,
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
  const payload = compressed ? Buffer.from(encodeCatalogAsset(bytes), "base64") : bytes;
  return {
    mime: "text/javascript",
    compressed,
    data: payload.toString("base64"),
  };
}

function htmlFor(manifest: Record<string, unknown>, open = "<script", close = "</script>"): string {
  return `<html>${open} type="__bundler/template">\n"<html></html>"\n  ${close}${open} type="__bundler/manifest">\n${JSON.stringify(manifest)}\n  ${close}</html>`;
}

describe("design system v1.5 source bootstrap", () => {
  const provenance = read(PROVENANCE_RELATIVE);
  const catalogSource = readFileSync(join(repoRoot, CATALOG_RELATIVE));

  it("records the provenance SHA-256", () => {
    const recorded = readProvenanceSha(read(SHA_RELATIVE));
    expect(recorded.hash).toBe(fileSha(join(repoRoot, PROVENANCE_RELATIVE)));
    expect(recorded.hash).toBe(PROVENANCE_SHA256);
    expect(recorded.hash).toHaveLength(64);
    expect(read("design-system/provenance/README.md")).toContain(recorded.hash);
  });

  it("finds one gzip-compressed catalog asset and keeps source bytes equal", () => {
    const extracted = catalogFromHtml(provenance);
    expect(extracted.catalog.entry.mime).toBe("application/javascript");
    expect(extracted.catalog.entry.compressed).toBe(true);
    expect(extracted.catalog.payload.equals(catalogSource)).toBe(true);
    expect(decodeAsset(extracted.catalog.entry).equals(catalogSource)).toBe(true);
    const historical = Buffer.from(extracted.catalog.entry.data, "base64");
    const recompressed = Buffer.from(encodeCatalogAsset(catalogSource), "base64");
    expect(recompressed.equals(historical)).toBe(true);
    expect(recompressed[9]).toBe(CATALOG_GZIP_OS_BYTE);
    // Host OS may differ (Linux 0x03); encoder must still normalize to provenance.
    const hostOs = gzipSync(catalogSource, CATALOG_GZIP_OPTIONS);
    expect(Buffer.from(encodeCatalogAsset(catalogSource), "base64")[9]).toBe(CATALOG_GZIP_OS_BYTE);
    expect(hostOs.length).toBe(recompressed.length);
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

  it("round-trips the bundle and reproduces the provenance SHA when unchanged", () => {
    const first = buildBundleHtml(provenance, catalogSource);
    const second = buildBundleHtml(provenance, catalogSource);
    expect(sha256(Buffer.from(first.html))).toBe(PROVENANCE_SHA256);
    expect(sha256(Buffer.from(second.html))).toBe(PROVENANCE_SHA256);
    expect(first.html).toBe(provenance);
    expect(first.catalogUuid).toBe("200cc67c-1d67-4440-892e-1a5855df8776");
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
    expect(() =>
      parseBundlerHtml(
        `<script type="__bundler/template">"x"</script><script type="__bundler/manifest">{</script>`,
      ),
    ).toThrow(/not JSON/);
    expect(() =>
      decodeAsset({ compressed: true, data: Buffer.from("not-gzip").toString("base64") }),
    ).toThrow(/gzip decompression failed/);
  });

  it.each([
    ["lowercase", "<script", "</script>"],
    ["uppercase", "<SCRIPT", "</SCRIPT>"],
    ["mixed-case", "<ScRiPt", "</ScRiPt>"],
    ["space before close >", "<script", "</script >"],
    ["junk before close >", "<script", "</script\t bar>"],
  ] as const)("parses %s SCRIPT tags", (_label, open, close) => {
    const html = htmlFor(
      {
        a: asset(
          "window.DS_CATALOG = { meta: { version: 'Design System v1.5' }, components: [] };",
        ),
      },
      open,
      close,
    );
    const parsed = parseBundlerHtml(html);
    expect(parsed.manifestScript.close.toLowerCase().replace(/\s+/g, "")).toBe("</script>");
    expect(findCatalogAsset(parsed.manifest).uuid).toBe("a");
  });

  it("checks catalog syntax with node", () => {
    const result = spawnSync(process.execPath, ["--check", join(repoRoot, CATALOG_RELATIVE)], {
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
  });
});
