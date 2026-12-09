# PR security and quality gates (EP-14-002 / #18)

Canonical **local** commands (same scripts CI invokes):

```bash
pnpm install --frozen-lockfile
pnpm format
pnpm lint
pnpm architecture
pnpm typecheck
pnpm test
pnpm coverage
pnpm build
pnpm security:secrets
pnpm security:dependencies
pnpm check
```

`pnpm check` does not run GitHub-hosted CodeQL, Docker image builds, or Trivy. Those are specialized GitHub Actions gates (`Security / CodeQL`, `Artifacts / Immutable release`).

## Tools added in #18

| Gate         | Tool                                                                                                                   | Why                                                                                                                                                                         |
| ------------ | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Coverage     | `@vitest/coverage-v8` 5.0.0                                                                                            | Standard V8 provider matching Vitest 5.0.0                                                                                                                                  |
| Secrets      | `secretlint` 13.0.5 + recommended preset + pattern rule                                                                | Maintained, lockfile-versioned, runs locally and in CI without a private-repo Gitleaks Action license                                                                       |
| Dependencies | `pnpm audit --audit-level=high`                                                                                        | GitHub dependency review / vulnerability alerts are unavailable on this private repository; pnpm audit is the fail-closed alternative                                       |
| SAST         | GitHub CodeQL `javascript-typescript` (`github/codeql-action` v4.37.9, SHA `cdf488f595d80d6e07e03d4674febd5ab45fa938`) | Analysis runs in CI. GitHub code scanning upload is not enabled on this private repo, so SARIF is fail-closed via `scripts/codeql-sarif-gate.mjs` instead of a silent skip. |

High-or-worse findings fail CI. Moderate findings are reported by `pnpm audit` but do not fail this gate.

Direct catalog bumps patch the advisories that have a patched release of a package this repo declares: `@nestjs/common`, `@nestjs/core` and `@nestjs/platform-fastify` `12.0.1` → `12.6.3` (GHSA-9c5c-9qcx-q35q, `>=12.0.2`; `12.6.3` pins the same `fastify@5.12.8` the API declares), `fastify` `5.12.1` → `5.12.8` (GHSA-667r-xxjv-c9mm, GHSA-p68q-wchp-6fh7, GHSA-hwr6-493r-vm6h, GHSA-9q9j-q6p8-xq58), `zod` `4.1.12` → `4.6.7` (GHSA-mrhx-c7xc-m3w5, `>=4.6.6`), Vite `7.3.6` → `7.3.8` (GHSA-587h-7wmj-h5pm, `>=7.3.7`), and `happy-dom` `20.14.0` → `21.0.4` (GHSA-834v-8h66-3h79 requires `>=21.0.4`; the `20.14.x` line stops at `20.14.6` and does not include the patched `20.14.7` named by GHSA-c8p4-j97h-3h8). `happy-dom` 21 disables CSS and iframe loading by default; that is test-environment behavior only.

Transitive overrides in `pnpm-workspace.yaml` are limited to parents whose declared range still admits the vulnerable version:

| Package         | Pin      | Why                                                                                                                                                                                                           |
| --------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `picomatch`     | `4.0.7`  | `dependency-cruiser` does not bring a patched release. GHSA-c2c7-rcm5-vvqj.                                                                                                                                   |
| `source-map-js` | `1.2.4`  | `postcss@8.5.28` and `magicast@0.5.4` allow `^1.2.1`. Newest `1.2.x` that satisfies both and patches GHSA-68fv-2mgg-jv7q (`>=1.2.2`).                                                                         |
| `seroval`       | `1.6.12` | `@tanstack/router-core` allows `^1.6.2` / `^1.6.7`. Newest `1.6` patch (`>=1.6.8`) for GHSA-97r2-qh9m-474h, GHSA-wp97-x4hv-qvhp and GHSA-7rv5-mrxv-xcr9. `1.9.1` was published the same day and is not taken. |
| `ws`            | `8.23.1` | `happy-dom@21.0.4` still allows `^8.21.0`. Patches GHSA-37g9-w4hg-h9qr (`>=8.23.0`) inside that range.                                                                                                        |

Vitest 5 peers `vite` `^6 || ^7 || ^8` and auto-installs Vite 8 where a package does not depend on Vite. That peer is locked at `8.2.6`, which patches GHSA-587h-7wmj-h5pm for the `8.2.x` line (`>=8.2.4`). It is not an override: a `vite@` convergence override made `pnpm peers check` treat the web catalog pin (Vite 7) as an unmet peer. `apps/web` stays on the Vite 7 catalog entry.

`@opentelemetry/resources` and `@opentelemetry/sdk-trace-base` are pinned at 2.8.0 (same 2.x major as 2.2.0) so the transitive `@opentelemetry/core` includes the GHSA-8988-4f7v-96qf baggage-header fix. Local/test observability remains disabled/in-memory with no remote exporter.

## CodeQL Action permissions (v4, local SARIF)

GitHub Code Scanning is disabled and `analyze` uses `upload: never`. The job does **not** keep the template permission `security-events: write` or `packages: read`.

Tried first with only `contents: read`. Run https://github.com/lagartoJuancho/controlpyme-ai/actions/runs/34097715940 initialized CodeQL v4, then `analyze` failed with:

```text
Resource not accessible by integration - https://docs.github.com/rest/actions/workflow-runs#get-a-workflow-run
```

That REST endpoint requires `actions: read`. The job therefore uses:

```yaml
permissions:
  contents: read
  actions: read
```

`analyze` also sets `upload-database: false` because that input defaults to `true` and would attempt a GitHub Code Scanning database upload that this private repo cannot use.

Confirmed on https://github.com/lagartoJuancho/controlpyme-ai/actions/runs/34098085108: CodeQL Action v4.37.9 (`cdf488f595d80d6e07e03d4674febd5ab45fa938`) initialized, extracted JS/TS, analyzed, wrote local SARIF, and `scripts/codeql-sarif-gate.mjs` reported `1 file(s), 0 blocking findings`. The job completed successfully without `security-events: write` or `packages: read`.

The same run still emits a **warning** that `security-events: read` would allow CodeQL Action API/experimental feature flags, with detail `Code scanning is not enabled for this repository`. That warning did not fail init, analyze, SARIF generation, or the local gate, so `security-events: read` is not added.

## Not applicable yet

- **IaC validation:** `infra/` is a layout placeholder without OpenTofu/Terraform.
- **ZAP:** no staging environment.
- **Auth/RLS/security suites:** no WorkOS, tenant persistence, or financial Commands.

## Immutable artifacts (#19)

Canonical commands (Docker required):

```bash
pnpm artifacts:build
pnpm artifacts:smoke
pnpm artifacts:verify
pnpm security:containers
```

| Gate   | Tool                                                                                                                                   | Why                                                                              |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| SAST   | GitHub CodeQL `javascript-typescript` (`github/codeql-action` v4.37.9)                                                                 | Unchanged from #18                                                               |
| Images | `deploy/Dockerfile` multi-target; Alpine toolchain + distroless Node 24 runtime, both digest-pinned, `linux/amd64`, no live OS upgrade | Real JS payloads via `tsc` emit + `pnpm deploy --prod`; final `CMD dist/main.js` |
| Trivy  | Trivy `0.74.0` (release tarball SHA256-pinned)                                                                                         | HIGH/CRITICAL fail-closed on `cpy-api`, `cpy-worker`, `cpy-scheduler`            |

See `quality/artifacts.md` for digest semantics and how #20 should `docker load` the saved archives without rebuild.

## Design System v1.5 immutable provenance exception

Authority: issue [#83](https://github.com/lagartoJuancho/controlpyme-ai/issues/83) comment `5757631225` (mirrored on PR [#80](https://github.com/lagartoJuancho/controlpyme-ai/pull/80) comment `5757633503`).

**THIS IS NOT A FALSE-POSITIVE DISMISSAL.** It is an accepted provenance-only security-risk exception for a single immutable recovery artifact.

| Field             | Value                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| Path              | `design-system/provenance/ControlPyme AI - Design System v1.5.html`                               |
| Approved SHA-256  | `ac9308a94f1899042899549a59392a47d74afb43de907c2beed12b91e238ba54`                                |
| CodeQL config     | `.github/codeql/codeql-config.yml` (`paths-ignore` exact path only)                               |
| Known rules/lines | `js/cross-window-information-leak` at 168, 195, 209, 348; `js/xss-through-dom` at 324 (two flows) |

Rationale:

- immutable historical recovery artifact;
- not editable implementation source;
- not ControlPyme product runtime;
- modifying it breaks the provenance SHA contract;
- generated handoff reuses the historical shell as accepted bootstrap debt.

Controls that remain in force:

- no `design-system/**` (or other broad) ignore;
- no rule suppression;
- no SARIF warning/error threshold change;
- no `continue-on-error` on CodeQL;
- repo-owned `design-system/src`, `scripts/design-system`, and `tests/design-system` stay in scan scope;
- `tests/security/design-system-provenance-exception.test.ts` hardcodes the approved SHA (not derived from `SHA256SUMS`) and fails if provenance bytes or the ignore scope drift.

### Invalidation triggers

This exception becomes invalid and requires a new security decision if any of the following happen:

- provenance SHA changes;
- provenance path changes;
- known findings materially expand;
- the historical shell becomes product runtime;
- the generated handoff is served from the ControlPyme production app/origin;
- a new repo-owned renderer replaces the historical shell.

A future repo-owned renderer does **not** inherit this exception.

## Retry policy

Material gates do not use `continue-on-error`, `allow-failure`, or retry-until-green.
