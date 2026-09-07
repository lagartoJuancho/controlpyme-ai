# Immutable deployable artifacts (#19)

Canonical local/CI authority for producing the four M0 artifacts. `pnpm build` remains TypeScript `--noEmit` verification. Runtime JavaScript payloads are produced only by `pnpm artifacts:build` (locally and in GitHub Actions).

## Commands

```bash
pnpm artifacts:build
pnpm artifacts:smoke
pnpm artifacts:verify
pnpm security:containers
```

`pnpm artifacts:build --rebuild-check` rebuilds the web archive a second time and rebuilds `cpy-api` to measure byte identity.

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

The final image `CMD` is `node dist/main.js`. No `tsx`, TypeScript, Vitest, Prettier, Turbo, or Git.

## Containers

One multi-target Dockerfile: `deploy/Dockerfile`.

- Platform: `linux/amd64`
- Base: `node:24.20.0-alpine@sha256:4caaaf42195bcd6f6f3559a413b20cb8f8ad089e231ee874cf7701643966689f` (also recorded in `quality/artifacts-policy.json`)
- Why Alpine: official `24.20.0-bookworm-slim` reports 60 HIGH/CRITICAL OS findings (`perl-base`, `zlib1g`, `util-linux`, …) with `fixed=none`. Alpine is still Node 24, digest-pinned, then `apk upgrade` plus removal of bundled npm/yarn/corepack.
- User: `node`
- Targets: `cpy-api`, `cpy-worker`, `cpy-scheduler`

Web is not containerized.

## Digest semantics

Release identity for promotion is **`archiveSha256`** of the stored files.

| Field                     | Meaning                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------- |
| `gitSha` / `sourceCommit` | Full Git commit                                                                                |
| `lockfileSha256`          | SHA256 of `pnpm-lock.yaml`                                                                     |
| `artifacts[].sha256`      | SHA256 of the stored archive bytes                                                             |
| `imageTag`                | Convenience `cpy-*:<FULL_GIT_SHA>` after `docker load`. Not sufficient as promotion authority. |
| `imageConfigId`           | Docker image config ID (`sha256:<64>`). Not a registry digest.                                 |
| `ociDigest`               | Always `null` in #19. Images are not pushed.                                                   |
| `builderImageDigest`      | Optional Buildx `containerimage.digest` recorded as build metadata only                        |
| `baseImageDigest`         | Pinned Node base digest                                                                        |

`latest`, `stable`, `current`, `prod`, and `staging` are forbidden as release tags.

Loading for a future #20 without rebuild:

```bash
docker load --input cpy-api-<FULL_GIT_SHA>.tar
```

Pushing that image to ECR/GHCR **will mint a new registry manifest digest**. Do not treat `imageConfigId` as a registry digest.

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

Docker-save archives often differ across rebuilds because BuildKit timestamps/layer metadata change. The manifest records a `cpy-api` rebuild comparison when `--rebuild-check` is used. Traceability is the SHA256 of the specific archive bytes produced by that run, not a claim of OCI byte identity.
