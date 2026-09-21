# ControlPyme AI — Baseline authority

The canonical aggregate execution source is **`CPY-MASTER-SOURCE v1.0`**.

## Current authority

### Product & architecture

- `CPY-BASE-01…13 v0.1`
- `CPY-BASE-14 v0.2` — current planning source; supersedes BASE-14 v0.1

The complete Level-1 source set is embedded verbatim/traceably in:

- `docs/baseline/sources/CPY-MASTER-SOURCE_v1.0.md`

Raw vendored architecture/planning sources also include:

- `docs/baseline/sources/13_requisitos_no_funcionales_arquitectura_tecnica_v0.1.md`
- `docs/baseline/sources/14_roadmap_github_backlog_plan_implementacion_v0.2.md`

`14_roadmap_github_backlog_plan_implementacion_v0.1.md` is retained only as historical/superseded source and is not planning authority.

### Design handoff

- `docs/baseline/sources/CPY-DESIGN-BASELINE_v1.0.md`
- `docs/baseline/sources/CPY-DESIGN-TRACEABILITY_v1.0.yml`
- Design System `v1.5 · FROZEN FOR IMPLEMENTATION HANDOFF` — its normalized 73-component manifest is included in the Master/Design Baseline. HTML bundles remain external visual references, not higher-order authority.
- Coverage: `A 52 · B 0 · C 0 · FROZEN`
- `80 / 80 SCR-*`
- 11 non-route contexts
- additional design contract `NEW-UX-AUD-001`

Editable Design System v1.5 source (does not supersede `CPY-DESIGN-BASELINE v1.0`):

- source: `design-system/src/ds-catalog.js`
- generator: `pnpm design-system:build`
- verifier: `pnpm design-system:verify`
- provenance: `design-system/provenance/ControlPyme AI - Design System v1.5.html`
- approved provenance SHA-256: `ac9308a94f1899042899549a59392a47d74afb43de907c2beed12b91e238ba54`

The editable source implements the Design System v1.5 authority. It does not outrank `CPY-BASE-01…14` or `CPY-DESIGN-BASELINE v1.0`.

## Precedence

1. `CPY-BASE-01…14` — domain, financial rules, ownership, states, permissions, Commands, source of truth, architecture, security and roadmap.
2. `CPY-DESIGN-BASELINE v1.0` — approved UX/UI representation; it cannot redefine Level 1.
3. Design System v1.5 — foundations/components/variants/visual behavior.
4. `CPY-DESIGN-TRACEABILITY v1.0` — machine-readable mapping; if it conflicts with normative text, the YAML is corrected.
5. Prototypes/bundles — visual/regression references only.

## Terminology reconciliation

BASE-13 `D-ARCH-349` / `D-ARCH-350` defines **`authorization_version`** as the persisted/session version used to invalidate stale authorization context. A B3 design artifact used `access_version` for the same semantics. The vendored Design Baseline/Master normalize that term to `authorization_version` by Level-1 precedence; behavior is unchanged.

## Open implementation gaps

Canonical OPEN gaps are exactly `G-1…G-7`.

- `G-1`, `G-2`, `G-3`: implementation-blocking only for affected fiscal scope.
- `G-4…G-7`: scoped security/technical/performance/storage debt.
- `G-8`, `G-9`: closed.
- `temporal-series-diff`: deferred non-blocking design candidate.
- `replacement-reference`: rejected.

## Integrity

Verify vendored canonical sources with:

```bash
cd docs/baseline/sources
sha256sum -c SHA256SUMS
```

Do not reformat or normalize vendored canonical source files in-place. A semantic change must be made in its owning artifact and incorporated through an explicit new/reconciled baseline version.

## Execution rule

A Ready issue must cite exact stable IDs and the implementing agent must have the cited source available in its working context. The Master v1.0 provides the complete aggregate Level-1 context; issues should still cite only relevant IDs/sections, not copy the whole Master.

Existing implementation evidence and `quality/requirements-map.yml` statuses remain evidence-driven. Vendoring this authority does **not** downgrade already verified `COVERED` requirements.
