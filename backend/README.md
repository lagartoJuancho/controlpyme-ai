# backend

Canonical modular-monolith modules will live under `backend/<module>` with this layering (D-ARCH-004):

```text
backend/<module>/
  domain/
  application/
  infrastructure/
  interfaces/
  public.ts
```

This directory is a layout placeholder created by EP-14-002. #13 adds executable dependency rules; it does not invent financial modules.

Do not add speculative product modules such as `sales`, `expenses`, `treasury`, or `reconciliation` here. Architecture-rule fixtures live under `tests/architecture/fixtures/` and are not domain code.

Cross-module consumption is allowed only through a module's public contract (`public.ts` or `@controlpyme/contracts`), never through `internal/` or `infrastructure/repositories/`.
