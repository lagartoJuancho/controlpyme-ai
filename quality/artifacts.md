# Immutable deployable artifacts (#19)

Canonical local/CI authority for producing the four M0 artifacts. `pnpm build` remains TypeScript `--noEmit` verification. Runtime JavaScript payloads are produced only by `pnpm artifacts:build` (locally and in GitHub Actions).

## Commands

```bash
pnpm artifacts:build
pnpm artifacts:smoke
pnpm artifacts:verify
pnpm security:containers
```

`pnpm artifacts:build --rebuild-check` rebuilds the web archive a second time and rebuilds `cpy-api` with `--no-cache` into `artifacts/out/.rebuild-check/` (non-promotable) while keeping the first archive as the canonical release artifact. Comparison records archive SHA256, image config ID, and Buildx image-manifest digest for both builds.

Docker is required for image build/smoke/Trivy. It is not part of `pnpm check`.

Output directory (gitignored): `artifacts/out/`.

## Artifacts

| Name          | Type                                   | File                               |
| ------------- | -------------------------------------- | ---------------------------------- |
| cpy-api       | docker-save archive                    | `cpy-api-<FULL_GIT_SHA>.tar`       |
| cpy-worker    | docker-save archive                    | `cpy-worker-<FULL_GIT_SHA>.tar`    |
| cpy-scheduler | docker-save archive                    | `cpy-scheduler-<FULL_GIT_SHA>.tar` |
| cpy-web       | deterministic gzip tar of Vite `dist/` | `cpy-web-<FULL_GIT_SHA>.tar.gz`    |

Also written:

- `release-manifest-<FULL_GIT_SHA>.json`
- `SHA256SUMS-<FULL_GIT_SHA>`
- `trivy/cpy-*-<FULL_GIT_SHA>.json`
- `.rebuild-check/` comparison outputs when `--rebuild-check` is used (not release artifacts)

Verify checksums:

```bash
cd artifacts/out
shasum -a 256 -c SHA256SUMS-<FULL_GIT_SHA>
pnpm artifacts:verify
```

## Backend runtime packaging

Apps still export/run TypeScript locally via `tsx` (`pnpm api:start`, etc.). Public `@controlpyme/config` and `@controlpyme/observability` `exports` stay on `./src/index.ts` so a normal checkout typechecks without a prior emit.

`artifacts:build` / the Docker builder:

1. `tsc --noEmit false` into `dist/` for config, observability, api, worker, scheduler;
2. stages a throwaway workspace that rewrites those `exports` to `./dist/*.js`;
3. `pnpm deploy --prod --legacy` into a payload directory;
4. copies that payload into the final image.

The final image CMD is `dist/main.js` (distroless ENTRYPOINT is `/nodejs/bin/node`). No `tsx`, TypeScript, Vitest, Prettier, Turbo, or Git.

## Containers

One multi-target Dockerfile: `deploy/Dockerfile`.

- Platform: `linux/amd64`
- Dockerfile frontend: `docker/dockerfile:1.7.1@sha256:a57df69d0ea827fb7266491f2813635de6f17269be881f696fbfdf2d83dda33e`
- Toolchain base: `node:24.20.0-alpine@sha256:4caaaf42195bcd6f6f3559a413b20cb8f8ad089e231ee874cf7701643966689f` (build only)
- Runtime base: `gcr.io/distroless/nodejs24-debian13:nonroot@sha256:23a384b4596ec311f78ac9c46af2b8cc0ed403d1f9c3c249111266d7f56319db`
- Why distroless runtime: Alpine/bookworm Node images report HIGH/CRITICAL findings that require a live OS package upgrade to clear. Distroless scans clean at HIGH/CRITICAL with a digest-pinned base and **no** `apk upgrade` / `apt-get upgrade`.
- User: `65532` (distroless nonroot)
- Targets: `cpy-api`, `cpy-worker`, `cpy-scheduler`
- Buildx `v0.37.0` + BuildKit `moby/buildkit:v0.32.2@sha256:040d34121c27906c4ff9ac152a30d52bf2c5d328d3bb748916bb3d2743c02528` (linux/amd64)

Web is not containerized. Artifact host Node for Vite is exactly `24.20.0` (recorded separately from `containerNodeVersion`).

## Source identity (PR vs develop)

**Option A (active):** On `pull_request`, `GIT_SHA` / `github.sha` is the **synthetic merge candidate** of the PR into `develop`. Artifact filenames and the manifest describe that merge tree. On `push` to `develop`, the SHA is the real develop commit. Do not label merge-candidate bytes as “PR HEAD”.

## Digest semantics

Release identity for promotion is **`archiveSha256`** of the stored files.

| Field                     | Meaning                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `gitSha` / `sourceCommit` | Full Git commit (merge candidate on PR; real SHA on develop push)                                                         |
| `hostNodeVersion`         | Exact Node that ran the host Web/Vite build                                                                               |
| `containerNodeVersion`    | Exact Node inside the runtime base                                                                                        |
| `lockfileSha256`          | SHA256 of `pnpm-lock.yaml`                                                                                                |
| `artifacts[].sha256`      | SHA256 of the stored archive bytes                                                                                        |
| `imageTag`                | Convenience `cpy-*:<FULL_GIT_SHA>` after `docker load`. Not sufficient as promotion authority.                            |
| `imageConfigId`           | Buildx `containerimage.config.digest` (fallback: docker image Id). Not a registry digest.                                 |
| `imageManifestDigest`     | Buildx `containerimage.digest` for the local build — image-manifest content identity, **not** an ECR/GHCR registry digest |
| `ociDigest`               | Always `null` in #19. Images are not pushed.                                                                              |
| `baseImageDigest`         | Pinned distroless runtime digest                                                                                          |

`latest`, `stable`, `current`, `prod`, and `staging` are forbidden as release tags.

Loading for a future #20 without rebuild:

```bash
docker load --input cpy-api-<FULL_GIT_SHA>.tar
```

Pushing that image to ECR/GHCR **will mint a new registry manifest digest**. Do not treat `imageConfigId` or `imageManifestDigest` as a registry digest.

## Smoke

Images are loaded from the saved archives, then:

- API: `/health` and `/ready` over the published port, SIGTERM, exit 0
- Worker/scheduler: process running, SIGTERM, exit 0 (no HTTP)
- Web: extract archive, temporary static Node harness, `GET /` → 200 with the SPA shell

Runtime env is non-secret: `APP_ENV=test`, `SERVICE_NAME=cpy-*`, `TELEMETRY_MODE=disabled`, `ERROR_TRACKING_MODE=disabled`, API `HTTP_HOST=0.0.0.0`.

## Trivy

Pinned `v0.74.0` (checksums in `quality/artifacts-policy.json`). HIGH and CRITICAL fail the gate. LOW/MEDIUM are printed. No ignore file, no `continue-on-error`.

## Reproducibility

Web archives are packed with sorted names, uid/gid 0, gzip `mtime=0`, and tar `mtime=SOURCE_DATE_EPOCH` (Git commit time). Vite is invoked with `SOURCE_DATE_EPOCH` set. Same-commit rebuilds are expected to be byte-identical for the web archive.

Container payloads normalize pnpm `.modules.yaml` `prunedAt` and clamp payload mtimes to `SOURCE_DATE_EPOCH` before the final COPY. Buildx runs with `--provenance=false --sbom=false`. Docker-save archives may still differ across independent rebuilds even when image config/manifest digests match (tar packaging metadata). `--rebuild-check` must use `--no-cache` and must not overwrite the canonical first archive. Traceability is the SHA256 of the specific archive bytes produced by that run, not a claim of docker-save byte identity.

`pnpm artifacts:verify` is fail-closed against `quality/artifacts-policy.json`: exact host/container Node, pnpm, platform, Dockerfile frontend, Buildx, BuildKit, and runtime base refs/digests; every OCI artifact must include a non-null `imageManifestDigest`; rebuild evidence requires `freshNoCache`, `canonicalPreserved`, dual identities, and consistent booleans. A packaging-only claim is accepted only when archives differ and both config IDs and valid non-null image-manifest digests match (`contentIdentityEquivalent`). `null === null` is not content identity.
