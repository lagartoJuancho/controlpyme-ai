# ControlPyme AI — Design System v1.5 source

Status: **SOURCE RECOVERED · ALIGNED TO CANONICAL DESIGN BASELINE**

Design System v1.5 is **FROZEN FOR IMPLEMENTATION HANDOFF**.

Baseline consolidation already exists in `CPY-DESIGN-BASELINE v1.0` (`APPROVED · FROZEN FOR IMPLEMENTATION HANDOFF`), vendored by #81 / #82. This directory is the editable Design System implementation source and its generator. It does not create a new baseline version, and this alignment does not itself freeze the baseline.

Authority stays the precedence in `docs/baseline/README.md`:

1. `CPY-BASE-01…14`
2. `CPY-DESIGN-BASELINE v1.0`
3. Design System v1.5
4. `CPY-DESIGN-TRACEABILITY v1.0`
5. prototypes and bundles as visual/regression references

`design-system/src/ds-catalog.js` is the canonical editable source for Design System v1.5. It does not outrank Level 1 or `CPY-DESIGN-BASELINE v1.0`. Editing it does not silently modify the frozen baseline. A material semantic change requires an explicit baseline/design decision and versioned reconciliation.

## Canonical editable source

`design-system/src/ds-catalog.js`

That file is the decompressed catalog asset. It assigns `window.DS_CATALOG`. Do not retype components, regressions, gaps, or changelog as a side effect of tooling.

## Repository-owned generator

`node ./scripts/design-system/build-v1.5-bundle.mjs`

Package script: `pnpm design-system:build`

The generator reads the immutable provenance bundle, finds the single asset that assigns `window.DS_CATALOG`, and replaces only that gzip payload. Every other bundled asset, the template, and the runtime stay as recovered bytes.

## Immutable historical provenance

`design-system/provenance/ControlPyme AI - Design System v1.5.html`

This is the downloaded recovery artifact. It is not the editable source of truth. See `design-system/provenance/README.md`.

Approved provenance SHA-256: `ac9308a94f1899042899549a59392a47d74afb43de907c2beed12b91e238ba54`

## Generated handoff artifact

`design-system/dist/ControlPyme AI - Design System v1.5.html`

Regenerate it with `pnpm design-system:build`. Do not hand-edit it, and do not treat it as the catalog source.

The repository already ignores every `dist/` directory. This bootstrap does not override that rule, so the generated file is a local handoff output, not a second committed copy of the provenance bundle. `pnpm design-system:verify` rebuilds it twice and requires the two outputs to match.

The generated v1.5 HTML is a **handoff/reference artifact only**. It is a historical handoff shell with accepted provenance-only security debt. Under the approved CodeQL provenance exception it **MUST NOT** be:

- embedded into the production ControlPyme app;
- served from the production app origin;
- used as an executable product UI surface.

Do not treat the artifact as safe for product runtime. A future repo-owned renderer does not inherit the provenance exception.

## Commands

- `pnpm design-system:extract-check` — provenance SHA, unique catalog asset, source parity
- `pnpm design-system:validate` — v1.5 invariants from canonical source, and from the generated bundle when it exists
- `pnpm design-system:baseline-check` — anti-drift check against `CPY-DESIGN-TRACEABILITY v1.0`
- `pnpm design-system:build` — write the handoff artifact
- `pnpm design-system:verify` — extract-check, validate, baseline-check, build twice, require identical output

## Future material Design System changes

Editing `ds-catalog.js` is not an implicit baseline mutation. For a future material change:

1. open an explicit design/baseline issue;
2. change and review the Design System source;
3. reconcile or version the owning design baseline where required;
4. update traceability;
5. run anti-drift verification;
6. only then treat the new semantics as frozen authority.

## Accepted bootstrap debt

The catalog is editable repository source. The historical renderer and bundler runtime stay opaque provenance and are reused as the handoff shell. This task does not reverse-engineer that renderer into React components. A later task may replace the shell if a repo-owned renderer is actually needed.

Compression used for the catalog asset is Node `zlib.gzipSync` at level 6 with `mtime: 0`, then the gzip OS byte is explicitly set to `0x13` to match the provenance header. Host OS must not affect the encoded payload: Linux zlib writes `0x03`, macOS writes `0x13`. Without that header normalization, CI fails the exact compressed parity check even when decompressed catalog bytes match. Two builds from the same source are byte-identical. For this bootstrap the unchanged catalog also regenerates a handoff file whose SHA-256 equals the provenance artifact.

## Render evidence

Automated render check: **NOT AVAILABLE**. This repository has no Playwright or Puppeteer runner, and none was added for alignment.

**MANUAL RENDER EVIDENCE — PRODUCT OWNER REPORTED**

Artifact SHA-256: `ac9308a94f1899042899549a59392a47d74afb43de907c2beed12b91e238ba54`

Reported manually on that exact provenance artifact, and unchanged generation reproduces the same SHA byte-for-byte:

- Design System v1.5 visible
- 73 components
- group "Lectura y auditoría · v1.5" rendered
- five promoted B4 variants rendered
- base regression 16
- regressionB4 14
- freeze block visible
- G-1…G-7 open
- G-8/G-9 closed
- replacement-reference discarded
- no browser console errors

This is product-owner reported manual evidence for that artifact SHA. It is not an automated test, not browser CI, and not independent automated verification.

Functional baselines CPY-BASE-13 and CPY-BASE-14 are unchanged and do not include this design-system source.
