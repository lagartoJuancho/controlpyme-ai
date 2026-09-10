# EP-14-002 / #20 — Staging delivery evidence

Sanitized durable evidence for the first successful AWS staging promote → smoke → teardown cycle.

## Authority

| Field                    | Value                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| Deploy SHA (`develop`)   | `f69c75c5f5d7a4be5c5e0265f8f042119b41e63d` (PR #34 merge)                                |
| Canonical #19 source SHA | `e62a0ee779e5d0edb82e2efcbce6142608f80c2f`                                               |
| Canonical #19 run        | `34211343482`                                                                            |
| Canonical #19 artifact   | `10050028534` / `cpy-artifacts-e62a0ee779e5d0edb82e2efcbce6142608f80c2f`                 |
| Staging deploy run       | [34402399778](https://github.com/lagartoJuancho/controlpyme-ai/actions/runs/34402399778) |
| AWS account / region     | `009293460199` / `sa-east-1`                                                             |
| Gate after verification  | `CPY_STAGING_ENABLED=false`                                                              |

Full packaged artifact (including tofu outputs): Actions artifact
`cpy-staging-evidence-e62a0ee779e5d0edb82e2efcbce6142608f80c2f-run-34402399778`.

## Results

- **Smoke**: `success` (`smoke-outcome.txt`, `smoke.json`)
  - Web exact promoted index SHA match
  - `/api/health` → 200 `{ "status": "ok" }`
  - ALB healthy targets = 1
  - ECS `cpy-api` / `cpy-worker` / `cpy-scheduler`: desired=1, running=1, `stoppedSinceRuntime=0`, verdict PASS
- **Teardown**: `teardown_ok=true` (Option-D resting: `runtime_enabled=false`)
- **Convergence**: `NO_CHANGES` / `detailedExitCode=0` (`convergence.json`)
- **Promotion**: digest-pinned reuse of #19 archives (`promotion-digests.json`); no rebuild

## Out of evidence scope (remain unverified here)

- Rolling replacement / continuous rolling-update policy (D-ARCH-310)
- Live application rollback exercise (D-ARCH-311)
- Broader CI/CD domain/migration/E2E coverage (D-ARCH-312)
- Full BASE-13 RC gate beyond technical staging path (D-ARCH-406)
- Complete toolchain registry breadth (D-ARCH-415)
