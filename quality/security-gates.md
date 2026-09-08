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

`picomatch` is overridden to `4.0.7` to patch GHSA-c2c7-rcm5-vvqj from `dependency-cruiser`. High-or-worse findings fail CI. Moderate findings are reported by `pnpm audit` but do not fail this gate.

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

## Retry policy

Material gates do not use `continue-on-error`, `allow-failure`, or retry-until-green.
