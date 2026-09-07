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

`pnpm check` does not run GitHub-hosted CodeQL. CodeQL is a specialized GitHub Actions gate.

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

GitHub Code Scanning is disabled and `analyze` uses `upload: never`. The CodeQL job therefore does **not** keep the template permissions `security-events: write`, `actions: read`, or `packages: read`.

Job permissions after the v4 migration:

```yaml
permissions:
  contents: read
```

`analyze` also sets `upload-database: false` because that input defaults to `true` and would attempt a GitHub Code Scanning database upload that this private repo cannot use.

Required permission evidence: the real `Security / CodeQL` GitHub Actions run on PR #29 after this change must complete init, JS/TS extract, analyze, local SARIF, and the SARIF gate with only `contents: read`. If that run fails for a documented permission error, only the failing permission may be restored here with the exact GitHub error.

## Not applicable yet

- **Trivy:** no canonical OCI/image artifact until #19. No fake image.
- **IaC validation:** `infra/` is a layout placeholder without OpenTofu/Terraform.
- **ZAP:** no staging environment.
- **Auth/RLS/security suites:** no WorkOS, tenant persistence, or financial Commands.

## Retry policy

Material gates do not use `continue-on-error`, `allow-failure`, or retry-until-green.
