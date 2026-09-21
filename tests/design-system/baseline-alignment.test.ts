import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { CATALOG_RELATIVE, loadCatalog } from "../../scripts/design-system/lib.mjs";
import {
  TRACEABILITY_RELATIVE,
  alignmentErrors,
  parseTraceabilityAlignment,
} from "../../scripts/design-system/baseline-align.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function canonical() {
  const catalog = loadCatalog(readFileSync(join(repoRoot, CATALOG_RELATIVE)));
  const traceability = parseTraceabilityAlignment(
    readFileSync(join(repoRoot, TRACEABILITY_RELATIVE), "utf8"),
  );
  return { catalog, traceability };
}

describe("design system v1.5 baseline alignment", () => {
  it("accepts the canonical traceability and catalog", () => {
    const { catalog, traceability } = canonical();
    expect(alignmentErrors(catalog, traceability)).toEqual([]);
  });

  it("fails when the component count drifts", () => {
    const { catalog, traceability } = canonical();
    catalog.components.push({ id: "extra-component" });
    expect(alignmentErrors(catalog, traceability).join("\n")).toMatch(/catalog components: 74/);
  });

  it("fails when the catalog version drifts", () => {
    const { catalog, traceability } = canonical();
    catalog.meta.version = "Design System v1.6";
    expect(alignmentErrors(catalog, traceability).join("\n")).toMatch(/catalog version/);
  });

  it("fails when a promoted B4 component is missing", () => {
    const { catalog, traceability } = canonical();
    catalog.components = catalog.components.filter((item) => item.id !== "audit-event-row");
    expect(alignmentErrors(catalog, traceability).join("\n")).toMatch(/audit-event-row: count 0/);
  });

  it("fails when replacement-reference becomes active", () => {
    const { catalog, traceability } = canonical();
    catalog.components.push({ id: "replacement-reference" });
    expect(alignmentErrors(catalog, traceability).join("\n")).toMatch(
      /replacement-reference: active/,
    );
  });

  it("fails when an open gap disappears", () => {
    const { catalog, traceability } = canonical();
    catalog.gapsB4.open = catalog.gapsB4.open.filter((gap) => gap.id !== "G-3");
    expect(alignmentErrors(catalog, traceability).join("\n")).toMatch(/open gaps/);
  });

  it("fails when the freeze status is missing", () => {
    const { catalog, traceability } = canonical();
    catalog.meta.frozen.state = "draft";
    expect(alignmentErrors(catalog, traceability).join("\n")).toMatch(/catalog freeze/);
  });

  it("fails closed on duplicate or missing traceability metadata", () => {
    expect(() => parseTraceabilityAlignment(`meta:\n  status: ONE\n  status: TWO\n`)).toThrow(
      /duplicate key: status/,
    );
    expect(() => parseTraceabilityAlignment("surfaces:\n- number: 1\n")).toThrow(/meta blocks: 0/);
    expect(() => parseTraceabilityAlignment("meta:\n  status:\n  design_system: v1.5\n")).toThrow(
      /missing value: status/,
    );
  });
});
