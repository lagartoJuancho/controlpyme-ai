# tests

Cross-cutting tests live here.

- `tests/toolchain`: layout and toolchain smoke tests from `#12` / `#15` / `#16`.
- `tests/architecture`: modular-monolith dependency gates from `#13`. Negative fixtures under `tests/architecture/fixtures/` are not domain code; those cases PASS when dependency-cruiser reports the named violation.
- `tests/config`, `tests/observability`, `tests/environment`: `#14` runtime config, OpenTelemetry foundation, Redis guard and Compose checks.
- API HTTP/lifecycle tests live in `apps/api`. Worker and scheduler process tests live in those workspaces.

Domain and financial suites belong to later issues.
