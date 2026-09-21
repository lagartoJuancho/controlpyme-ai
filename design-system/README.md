# ControlPyme AI — Design System v1.5 source bootstrap

Status: **SOURCE RECOVERED — BASELINE CONSOLIDATION STILL PENDING**

This directory recovers the already-reviewed Design System v1.5 catalog so it can be edited in the repository. It does not consolidate or re-freeze the design system, and it does not implement product screens.

Do not treat this as a design change. Do not mark v1.5 consolidated in repository governance from this bootstrap.

## Canonical editable source

`design-system/src/ds-catalog.js`

That file is the decompressed catalog asset. It assigns `window.DS_CATALOG`. Do not retype components, regressions, gaps, or changelog.

## Repository-owned generator

`node ./scripts/design-system/build-v1.5-bundle.mjs`

Package script: `pnpm design-system:build`

The generator reads the immutable provenance bundle, finds the single asset that assigns `window.DS_CATALOG`, and replaces only that gzip payload. Every other bundled asset, the template, and the runtime stay as recovered bytes.

## Immutable historical provenance

`design-system/provenance/ControlPyme AI - Design System v1.5.html`

This is the downloaded recovery artifact. It is not the editable source of truth. See `design-system/provenance/README.md`.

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
- `pnpm design-system:build` — write the handoff artifact
- `pnpm design-system:verify` — extract-check, validate, build twice, require identical output

## Accepted bootstrap debt

The catalog is now editable repository source. The historical renderer and bundler runtime stay opaque provenance and are reused as the handoff shell. This task does not reverse-engineer that renderer into React components. A later task may replace the shell if a repo-owned renderer is actually needed.

Compression used for the catalog asset is Node `zlib.gzipSync` at level 6 with `mtime: 0`, then the gzip OS byte is explicitly set to `0x13` to match the provenance header. Host OS must not affect the encoded payload: Linux zlib writes `0x03`, macOS writes `0x13`. Without that header normalization, CI fails the exact compressed parity check even when decompressed catalog bytes match. Two builds from the same source are byte-identical. For this bootstrap the unchanged catalog also regenerates a handoff file whose SHA-256 equals the provenance artifact.

## Render smoke

This repository has no Playwright or Puppeteer runner. Automated render check: **NOT AVAILABLE**. Manual render smoke remains required. A previous manual check of the downloaded artifact is not an automated pass for this bootstrap.

Functional baselines CPY-BASE-13 and CPY-BASE-14 are unchanged and do not include this design-system source.
