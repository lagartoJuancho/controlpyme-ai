/**
 * Narrow fail-closed reader for CPY-DESIGN-TRACEABILITY v1.0 alignment fields.
 * Not a general YAML parser. The vendored file stores:
 * - meta.status
 * - meta.design_system = "v1.5 · FROZEN FOR IMPLEMENTATION HANDOFF"
 * - meta.active_ds_components = 73
 * - top-level rejected_components, open_gaps, closed_gaps
 * Promoted B4 ids are surface component references, not a meta.promoted_v1_5 list.
 */

export const TRACEABILITY_RELATIVE = "docs/baseline/sources/CPY-DESIGN-TRACEABILITY_v1.0.yml";

export const TRACEABILITY_STATUS = "APPROVED · FROZEN FOR IMPLEMENTATION HANDOFF";
export const TRACEABILITY_DESIGN_SYSTEM = "v1.5 · FROZEN FOR IMPLEMENTATION HANDOFF";
export const CATALOG_VERSION = "Design System v1.5";
export const CATALOG_FREEZE_PREFIX = "Design System v1.5 · FROZEN FOR IMPLEMENTATION HANDOFF";

export const PROMOTED_V1_5 = [
  "directional-invoice-detail",
  "estimate-confirmed-pair",
  "audit-event-row",
  "audit-change-detail",
  "export-context-summary",
];

export const OPEN_GAP_IDS = ["G-1", "G-2", "G-3", "G-4", "G-5", "G-6", "G-7"];
export const CLOSED_GAP_IDS = ["G-8", "G-9"];
export const REJECTED_COMPONENT = "replacement-reference";

function fail(message) {
  throw new Error(message);
}

function stripQuotes(value) {
  const text = value.trim();
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("'") && text.endsWith("'"))
  ) {
    return text.slice(1, -1);
  }
  return text;
}

function splitTopLevel(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let current = null;
  for (const line of lines) {
    const keyMatch = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (keyMatch && !line.startsWith("-") && !line.startsWith(" ")) {
      if (current) {
        blocks.push(current);
      }
      current = { key: keyMatch[1], inline: keyMatch[2], lines: [] };
      continue;
    }
    if (!current) {
      if (line.trim() === "" || line.trim().startsWith("#")) {
        continue;
      }
      fail(`traceability content before a top-level key: ${line}`);
    }
    current.lines.push(line);
  }
  if (current) {
    blocks.push(current);
  }
  return blocks;
}

function requireOne(blocks, key) {
  const hits = blocks.filter((block) => block.key === key);
  if (hits.length !== 1) {
    fail(`traceability ${key} blocks: ${hits.length}`);
  }
  return hits[0];
}

function parseMapping(block, label) {
  const scalars = {};
  const lists = {};
  const seen = new Set();
  const lines = block.lines;
  if (block.inline && block.inline.trim() !== "") {
    fail(`${label} must be a mapping, not a scalar`);
  }
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === "" || line.trim().startsWith("#")) {
      index += 1;
      continue;
    }
    const keyMatch = /^(\s*)([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!keyMatch || line.trimStart().startsWith("-")) {
      fail(`${label} malformed line: ${line}`);
    }
    const key = keyMatch[2];
    if (seen.has(key)) {
      fail(`${label} duplicate key: ${key}`);
    }
    seen.add(key);
    const inline = keyMatch[3];
    const next = lines[index + 1] ?? "";
    const nextIsList = /^\s*-\s+/.test(next);
    if (inline.trim() === "" && nextIsList) {
      const items = [];
      index += 1;
      while (index < lines.length && /^\s*-\s+/.test(lines[index])) {
        const item = lines[index].replace(/^\s*-\s+/, "");
        if (/^[A-Za-z_][\w-]*:/.test(item)) {
          items.push({ kind: "map", idLine: item, lines: [lines[index]] });
          index += 1;
          while (
            index < lines.length &&
            !/^\s*-\s+/.test(lines[index]) &&
            lines[index].trim() !== ""
          ) {
            if (/^[A-Za-z_]/.test(lines[index]) && !lines[index].startsWith(" ")) {
              break;
            }
            items[items.length - 1].lines.push(lines[index]);
            index += 1;
          }
          continue;
        }
        items.push({ kind: "scalar", value: stripQuotes(item) });
        index += 1;
      }
      lists[key] = items;
      continue;
    }
    if (inline.trim() === "") {
      fail(`${label} missing value: ${key}`);
    }
    scalars[key] = stripQuotes(inline);
    index += 1;
  }
  return { scalars, lists };
}

function parseCount(value, key) {
  if (!/^[0-9]+$/.test(value)) {
    fail(`traceability ${key} is not an integer: ${value}`);
  }
  return Number(value);
}

function idsFromList(items, label) {
  const ids = [];
  for (const item of items) {
    if (item.kind !== "map") {
      fail(`${label} entry is not a mapping`);
    }
    const match = /^id:\s*(.+)$/.exec(item.idLine.trim());
    if (!match) {
      fail(`${label} entry is missing id`);
    }
    ids.push(stripQuotes(match[1]));
  }
  const unique = new Set(ids);
  if (unique.size !== ids.length) {
    fail(`${label} contains duplicate ids`);
  }
  return ids;
}

function promotedMentions(text) {
  const found = new Map(PROMOTED_V1_5.map((id) => [id, 0]));
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const match = /^\s*-\s+([A-Za-z0-9-]+)\s*$/.exec(line);
    if (!match || !found.has(match[1])) {
      continue;
    }
    found.set(match[1], found.get(match[1]) + 1);
  }
  return found;
}

export function parseTraceabilityAlignment(text) {
  const blocks = splitTopLevel(text);
  const metaBlock = requireOne(blocks, "meta");
  const meta = parseMapping(metaBlock, "meta");
  for (const key of ["status", "design_system"]) {
    if (!(key in meta.scalars)) {
      fail(`meta missing ${key}`);
    }
  }
  const countKeys = ["design_system_components", "active_ds_components"].filter(
    (key) => key in meta.scalars,
  );
  if (countKeys.length === 0) {
    fail("meta missing component count");
  }
  const counts = countKeys.map((key) => parseCount(meta.scalars[key], key));
  if (new Set(counts).size !== 1) {
    fail("meta component count keys disagree");
  }
  if (meta.lists.promoted_v1_5) {
    const promoted = meta.lists.promoted_v1_5;
    if (promoted.some((item) => item.kind !== "scalar")) {
      fail("meta promoted_v1_5 must be a scalar list");
    }
    const ids = promoted.map((item) => item.value);
    if (ids.join(",") !== PROMOTED_V1_5.join(",")) {
      fail(`meta promoted_v1_5: ${ids.join(",") || "missing"}`);
    }
  }
  const rejectedItems = scalarList(
    requireOne(blocks, "rejected_components"),
    "rejected_components",
  );
  const openIds = idsFromList(idList(requireOne(blocks, "open_gaps"), "open_gaps"), "open_gaps");
  const closedIds = idsFromList(
    idList(requireOne(blocks, "closed_gaps"), "closed_gaps"),
    "closed_gaps",
  );
  const mentions = promotedMentions(text);
  for (const id of PROMOTED_V1_5) {
    if (mentions.get(id) < 1) {
      fail(`traceability missing promoted component ${id}`);
    }
  }

  return {
    status: meta.scalars.status,
    designSystem: meta.scalars.design_system,
    componentCount: counts[0],
    promotedIds: [...PROMOTED_V1_5],
    rejectedComponents: rejectedItems,
    openGapIds: openIds,
    closedGapIds: closedIds,
  };
}

function scalarList(block, label) {
  const items = [];
  for (const line of block.lines) {
    if (line.trim() === "" || line.trim().startsWith("#")) {
      continue;
    }
    const match = /^\s*-\s+(.+)$/.exec(line);
    if (!match) {
      fail(`${label} malformed line: ${line}`);
    }
    if (/:/.test(match[1])) {
      fail(`${label} expected a scalar: ${line}`);
    }
    items.push(stripQuotes(match[1]));
  }
  if (items.length === 0) {
    fail(`${label} is empty`);
  }
  return items;
}

function idList(block, label) {
  const items = [];
  let index = 0;
  const lines = block.lines;
  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === "" || line.trim().startsWith("#")) {
      index += 1;
      continue;
    }
    const start = /^\s*-\s+id:\s*(.+)$/.exec(line);
    if (!start) {
      fail(`${label} malformed line: ${line}`);
    }
    items.push({ kind: "map", idLine: `id: ${start[1].trim()}` });
    index += 1;
    while (index < lines.length && !/^\s*-\s+id:/.test(lines[index])) {
      index += 1;
    }
  }
  if (items.length === 0) {
    fail(`${label} is empty`);
  }
  return items;
}

function componentIds(catalog) {
  if (!Array.isArray(catalog?.components)) {
    return [];
  }
  return catalog.components.map((item) => item?.id);
}

export function alignmentErrors(catalog, traceability) {
  const errors = [];
  if (traceability.status !== TRACEABILITY_STATUS) {
    errors.push(`traceability status: ${traceability.status}`);
  }
  if (traceability.designSystem !== TRACEABILITY_DESIGN_SYSTEM) {
    errors.push(`traceability design_system: ${traceability.designSystem}`);
  }
  if (traceability.componentCount !== 73) {
    errors.push(`traceability components: ${traceability.componentCount}`);
  }
  if (catalog?.meta?.version !== CATALOG_VERSION) {
    errors.push(`catalog version: ${catalog?.meta?.version ?? "missing"}`);
  }
  const freeze = catalog?.meta?.frozen?.state;
  if (typeof freeze !== "string" || !freeze.includes(CATALOG_FREEZE_PREFIX)) {
    errors.push("catalog freeze: missing FROZEN FOR IMPLEMENTATION HANDOFF");
  }
  const ids = componentIds(catalog);
  if (ids.length !== traceability.componentCount || ids.length !== 73) {
    errors.push(`catalog components: ${ids.length}`);
  }
  for (const id of PROMOTED_V1_5) {
    const count = ids.filter((item) => item === id).length;
    if (count !== 1) {
      errors.push(`${id}: count ${count}`);
    }
  }
  if (ids.includes(REJECTED_COMPONENT)) {
    errors.push("replacement-reference: active");
  }
  const discarded = Array.isArray(catalog?.discarded) ? catalog.discarded : [];
  const discardedHit = discarded.some(
    (entry) => typeof entry === "string" && entry.includes(REJECTED_COMPONENT),
  );
  if (!discardedHit || !traceability.rejectedComponents.includes(REJECTED_COMPONENT)) {
    errors.push("replacement-reference: not rejected");
  }
  const open = (catalog?.gapsB4?.open ?? []).map((gap) => gap?.id);
  const closed = (catalog?.gapsB4?.closed ?? []).map((gap) => gap?.id);
  if (
    open.join(",") !== OPEN_GAP_IDS.join(",") ||
    traceability.openGapIds.join(",") !== OPEN_GAP_IDS.join(",")
  ) {
    errors.push(
      `open gaps: catalog ${open.join(",") || "missing"} traceability ${traceability.openGapIds.join(",") || "missing"}`,
    );
  }
  if (
    closed.join(",") !== CLOSED_GAP_IDS.join(",") ||
    traceability.closedGapIds.join(",") !== CLOSED_GAP_IDS.join(",")
  ) {
    errors.push(
      `closed gaps: catalog ${closed.join(",") || "missing"} traceability ${traceability.closedGapIds.join(",") || "missing"}`,
    );
  }
  return errors;
}
