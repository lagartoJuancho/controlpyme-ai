# ControlPyme AI — Baseline authority

The canonical execution baseline is **CPY-BASE-01 through CPY-BASE-14 v0.1**.

Canonical source filenames:

1. `01_alcance_limites_actores_definicion_funcional_v0.1.md`
2. `02_modelo_conceptual_lenguaje_dominio_v0.1.md`
3. `03_reglas_financieras_v0.1.md`
4. `04_estados_y_transiciones_v0.1.md`
5. `05_flujos_end_to_end_v0.1.md`
6. `06_excepciones_y_casos_conflictivos_v0.1.md`
7. `07_caja_conciliacion_forecast_v0.1.md`
8. `08_arquitectura_informacion_navegacion_v0.1.md`
9. `09_especificacion_pantallas_interacciones_web_v0.1.md`
10. `10_whatsapp_v0.1.md`
11. `11_ia_politicas_confianza_v0.1.md`
12. `12_auditoria_documentos_evidencia_v0.1.md`
13. `13_requisitos_no_funcionales_arquitectura_tecnica_v0.1.md`
14. `14_roadmap_github_backlog_plan_implementacion_v0.1.md`

## Local availability

Only **CPY-BASE-13** and **CPY-BASE-14** v0.1 are vendored in this repository:

- `docs/baseline/sources/13_requisitos_no_funcionales_arquitectura_tecnica_v0.1.md`
- `docs/baseline/sources/14_roadmap_github_backlog_plan_implementacion_v0.1.md`

Canonical SHA-256 checksums are recorded in `docs/baseline/sources/SHA256SUMS` and must be verified before treating those files as authority. Do not reformat, rewrite, or normalize those sources.

**CPY-BASE-01 through CPY-BASE-12 are not vendored here.** An issue that cites any of those sources remains **Blocked** for the affected scope until the implementing agent has the cited file available in its working context.

## Execution rule

A Ready issue must cite exact stable IDs and the implementing agent must have the cited source available in its working context. If the cited source is not available, the affected scope is **Blocked**; legacy repository documents are never a substitute for an absent baseline source.

## Conflict precedence

When inherited repository documentation or code reflects a previous implementation and conflicts with the closed baseline, the baseline wins unless a formal baseline revision says otherwise.

Known bootstrap example: the inherited repository README describes a previous Next.js/FastAPI/Python/npm/Redis shape, while CPY-BASE-13 fixes the execution architecture used by EP-14-002. Existing implementation is evidence of current state, not architecture authority.

## Stable IDs

Issues and PRs reference stable IDs (`D-*`, `R-*`, `ST-*`, `FLW-*`, `INV-*`, `SCR-*`, `D-UI-*`, `D-WA-*`, `D-AI-*`, `D-ARCH-*`, etc.). Do not create GitHub labels per requirement ID.

`quality/requirements-map.yml` owns the machine-readable requirement → milestone/epic/verification mapping.
