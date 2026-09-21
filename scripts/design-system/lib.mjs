import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import vm from "node:vm";

export const CATALOG_SIGNATURE = "window.DS_CATALOG";
export const PROVENANCE_RELATIVE =
  "design-system/provenance/ControlPyme AI - Design System v1.5.html";
export const CATALOG_RELATIVE = "design-system/src/ds-catalog.js";
export const DIST_RELATIVE = "design-system/dist/ControlPyme AI - Design System v1.5.html";
export const SHA_RELATIVE = "design-system/provenance/SHA256SUMS";

/**
 * Historical catalog gzip uses Node zlib level 6 with mtime 0.
 * zlib also writes a host OS byte (macOS 0x13, Linux 0x03). That byte is
 * normalized after compression so the payload is platform-independent and can
 * match the provenance catalog gzip on CI Linux.
 */
export const CATALOG_GZIP_OPTIONS = { level: 6, mtime: 0 };
/** Provenance catalog gzip OS byte (unknown / other). */
export const CATALOG_GZIP_OS_BYTE = 0x13;
export const PROVENANCE_SHA256 = "ac9308a94f1899042899549a59392a47d74afb43de907c2beed12b91e238ba54";

const B4_IDS = [
  "directional-invoice-detail",
  "estimate-confirmed-pair",
  "audit-event-row",
  "audit-change-detail",
  "export-context-summary",
];

const B4_GROUP = "Lectura y auditoría · v1.5";

const REGRESSION_COUNTS = {
  regression: 16,
  regressionC1: 10,
  regressionC2: 14,
  regressionC3: 8,
  regressionB1: 9,
  regressionB2: 12,
  regressionB3: 15,
  regressionB4: 14,
};

export function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export function parseBundlerHtml(html) {
  if (typeof html !== "string" || html.length === 0) {
    throw new Error("provenance HTML is empty");
  }
  // Index-based, case-insensitive SCRIPT scanning. Avoids CodeQL js/bad-tag-filter
  // regex findings while still accepting mixed-case tags and junk before `>`.
  const scripts = [];
  const lower = html.toLowerCase();
  let cursor = 0;
  while (cursor < html.length) {
    const openIdx = lower.indexOf("<script", cursor);
    if (openIdx === -1) {
      break;
    }
    const afterName = openIdx + "<script".length;
    if (afterName < html.length && /[a-z0-9]/i.test(html[afterName] ?? "")) {
      cursor = afterName;
      continue;
    }
    const openEnd = html.indexOf(">", openIdx);
    if (openEnd === -1) {
      break;
    }
    const closeIdx = lower.indexOf("</script", openEnd + 1);
    if (closeIdx === -1) {
      break;
    }
    const closeEnd = html.indexOf(">", closeIdx);
    if (closeEnd === -1) {
      break;
    }
    const open = html.slice(openIdx, openEnd + 1);
    const body = html.slice(openEnd + 1, closeIdx);
    const close = html.slice(closeIdx, closeEnd + 1);
    const attrs = open.slice("<script".length, open.length - 1);
    const typeMatch = /type\s*=\s*"([^"]+)"/i.exec(attrs);
    scripts.push({
      type: typeMatch?.[1] ?? "",
      body,
      start: openIdx,
      end: closeEnd + 1,
      open,
      close,
    });
    cursor = closeEnd + 1;
  }
  const manifestScript = scripts.filter((script) => script.type === "__bundler/manifest");
  const templateScript = scripts.filter((script) => script.type === "__bundler/template");
  if (manifestScript.length !== 1) {
    throw new Error("provenance manifest is missing");
  }
  if (templateScript.length !== 1 || templateScript[0].body.trim().length === 0) {
    throw new Error("provenance template is missing");
  }
  let manifest;
  try {
    manifest = JSON.parse(manifestScript[0].body);
  } catch (error) {
    throw new Error(
      `provenance manifest is not JSON: ${error instanceof Error ? error.message : error}`,
    );
  }
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Error("provenance manifest is missing");
  }
  return {
    scripts,
    manifestScript: manifestScript[0],
    templateScript: templateScript[0],
    manifest,
  };
}

export function decodeAsset(entry) {
  if (!entry || typeof entry.data !== "string") {
    throw new Error("manifest asset is missing data");
  }
  const raw = Buffer.from(entry.data, "base64");
  if (entry.compressed === true) {
    try {
      return gunzipSync(raw);
    } catch (error) {
      throw new Error(
        `gzip decompression failed: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
  return raw;
}

export function encodeCatalogAsset(sourceBytes) {
  const gzip = Buffer.from(gzipSync(sourceBytes, CATALOG_GZIP_OPTIONS));
  // zlib sets OS from the host; force the historical provenance OS byte.
  gzip[9] = CATALOG_GZIP_OS_BYTE;
  return gzip.toString("base64");
}

export function findCatalogAsset(manifest) {
  const hits = [];
  for (const [uuid, entry] of Object.entries(manifest)) {
    const payload = decodeAsset(entry);
    if (payload.includes(Buffer.from(CATALOG_SIGNATURE))) {
      hits.push({ uuid, entry, payload });
    }
  }
  if (hits.length !== 1) {
    throw new Error(
      `CATALOG_EXTRACTION_AMBIGUOUS: expected exactly one ${CATALOG_SIGNATURE} asset, found ${hits.length}`,
    );
  }
  return hits[0];
}

export function loadCatalog(source) {
  const text = Buffer.isBuffer(source) ? source.toString("utf8") : String(source);
  if (!text.includes(CATALOG_SIGNATURE)) {
    throw new Error("canonical catalog JS does not produce window.DS_CATALOG");
  }
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox, { timeout: 5000 });
  if (!sandbox.window.DS_CATALOG || typeof sandbox.window.DS_CATALOG !== "object") {
    throw new Error("canonical catalog JS does not produce window.DS_CATALOG");
  }
  return sandbox.window.DS_CATALOG;
}

export function deepEqual(left, right) {
  if (Object.is(left, right)) {
    return true;
  }
  if (typeof left !== typeof right) {
    return false;
  }
  if (left === null || right === null || typeof left !== "object") {
    return false;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
      return false;
    }
    return left.every((item, index) => deepEqual(item, right[index]));
  }
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  return leftKeys.every(
    (key) => Object.prototype.hasOwnProperty.call(right, key) && deepEqual(left[key], right[key]),
  );
}

function serializeManifest(originalBody, manifest) {
  const trimmed = originalBody.trim();
  if (JSON.stringify(JSON.parse(trimmed)) !== trimmed) {
    throw new Error("provenance manifest JSON is not JSON.stringify-stable; refusing to rewrite");
  }
  const start = originalBody.indexOf(trimmed);
  return `${originalBody.slice(0, start)}${JSON.stringify(manifest)}${originalBody.slice(start + trimmed.length)}`;
}

export function buildBundleHtml(provenanceHtml, catalogSource) {
  const parsed = parseBundlerHtml(provenanceHtml);
  const catalog = findCatalogAsset(parsed.manifest);
  const sourceBytes = Buffer.isBuffer(catalogSource) ? catalogSource : Buffer.from(catalogSource);
  loadCatalog(sourceBytes);
  const nextManifest = { ...parsed.manifest };
  nextManifest[catalog.uuid] = {
    ...catalog.entry,
    data: encodeCatalogAsset(sourceBytes),
  };
  const nextBody = serializeManifest(parsed.manifestScript.body, nextManifest);
  const html =
    provenanceHtml.slice(0, parsed.manifestScript.start) +
    `${parsed.manifestScript.open}${nextBody}${parsed.manifestScript.close}` +
    provenanceHtml.slice(parsed.manifestScript.end);
  const rebuilt = parseBundlerHtml(html);
  if (!rebuilt.templateScript) {
    throw new Error("provenance template is missing");
  }
  const rebuiltCatalog = findCatalogAsset(rebuilt.manifest);
  if (!rebuiltCatalog.payload.equals(sourceBytes)) {
    throw new Error("generated catalog cannot be re-extracted");
  }
  if (!deepEqual(loadCatalog(rebuiltCatalog.payload), loadCatalog(sourceBytes))) {
    throw new Error("generated catalog differs semantically from canonical source");
  }
  for (const [uuid, entry] of Object.entries(parsed.manifest)) {
    if (uuid === catalog.uuid) {
      continue;
    }
    const before = decodeAsset(entry);
    const after = decodeAsset(rebuilt.manifest[uuid]);
    if (!before.equals(after)) {
      throw new Error(`non-catalog asset ${uuid} changed`);
    }
  }
  return { html, catalogUuid: catalog.uuid };
}

export function validateCatalog(catalog) {
  const errors = [];
  if (catalog?.meta?.version !== "Design System v1.5") {
    errors.push(`version: ${catalog?.meta?.version ?? "missing"}`);
  }
  if (!Array.isArray(catalog.components) || catalog.components.length !== 73) {
    errors.push(`components: ${catalog.components?.length ?? "missing"}`);
  }
  for (const [key, expected] of Object.entries(REGRESSION_COUNTS)) {
    const actual = catalog[key];
    if (!Array.isArray(actual) || actual.length !== expected) {
      errors.push(`${key}: ${Array.isArray(actual) ? actual.length : "missing"}`);
    }
  }
  const frozenHits = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") {
      return;
    }
    if (
      typeof node.state === "string" &&
      node.state.includes("FROZEN FOR IMPLEMENTATION HANDOFF")
    ) {
      frozenHits.push(node.state);
    }
    for (const value of Object.values(node)) {
      walk(value);
    }
  };
  walk(catalog);
  if (frozenHits.length === 0) {
    errors.push("freeze: missing FROZEN FOR IMPLEMENTATION HANDOFF");
  }
  for (const id of B4_IDS) {
    const component = catalog.components?.find((item) => item?.id === id);
    if (!component) {
      errors.push(`${id}: missing`);
      continue;
    }
    if (component.group !== B4_GROUP) {
      errors.push(`${id}: group ${component.group}`);
    }
    if (!Array.isArray(component.states)) {
      errors.push(`${id}: states is not an array`);
    }
    if (typeof component.behavior !== "string" || component.behavior.length === 0) {
      errors.push(`${id}: behavior missing`);
    }
    if (Object.prototype.hasOwnProperty.call(component, "rule")) {
      errors.push(`${id}: rule present`);
    }
  }
  const open = (catalog.gapsB4?.open ?? []).map((gap) => gap.id);
  const closed = (catalog.gapsB4?.closed ?? []).map((gap) => gap.id);
  const expectedOpen = ["G-1", "G-2", "G-3", "G-4", "G-5", "G-6", "G-7"];
  const expectedClosed = ["G-8", "G-9"];
  if (open.join(",") !== expectedOpen.join(",")) {
    errors.push(`gapsB4.open: ${open.join(",") || "missing"}`);
  }
  if (closed.join(",") !== expectedClosed.join(",")) {
    errors.push(`gapsB4.closed: ${closed.join(",") || "missing"}`);
  }
  const discarded = Array.isArray(catalog.discarded) ? catalog.discarded : [];
  const rejected = discarded.some(
    (entry) => typeof entry === "string" && entry.includes("replacement-reference"),
  );
  const promoted = catalog.components?.some((item) => item?.id === "replacement-reference");
  if (!rejected || promoted) {
    errors.push("replacement-reference: not discarded");
  }
  return { ok: errors.length === 0, errors };
}

export function readProvenanceSha(text) {
  const line = text
    .split("\n")
    .map((item) => item.trim())
    .find((item) => item.length > 0 && !item.startsWith("#"));
  if (!line) {
    throw new Error("SHA256SUMS is empty");
  }
  const [hash, ...name] = line.split(/\s+/);
  return { hash, name: name.join(" ") };
}

export function catalogFromHtml(html) {
  const parsed = parseBundlerHtml(html);
  const catalog = findCatalogAsset(parsed.manifest);
  return { parsed, catalog, loaded: loadCatalog(catalog.payload) };
}

export function fileSha(path) {
  return sha256(readFileSync(path));
}
