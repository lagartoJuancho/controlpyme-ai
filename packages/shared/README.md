# @controlpyme/shared — LEGACY/TRANSITIONAL

This package is **not** architecture authority. It holds leftover bootstrap artifacts (document statuses/types, extraction, review policy, audit event labels) from the previous Next.js/FastAPI shape.

Canonical packages are:

- `@controlpyme/contracts`
- `@controlpyme/shared-kernel`
- `@controlpyme/config`
- `@controlpyme/observability`

Do **not** move these artifacts into `shared-kernel` or `contracts` merely to retire this folder. They are not Shared Kernel primitives.

Temporary exception: `apps/web` may keep importing this package until issue #17 replaces Next.js. That exception is encoded in `dependency-cruiser.cjs` as `no-canonical-legacy-shared` and is not a general allow-list for `@controlpyme/shared`.
