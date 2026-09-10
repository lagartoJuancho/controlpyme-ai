# ControlPyme AI — GitHub Bootstrap

**Authority:** CPY-BASE-14 v0.1, especialmente D-PLAN-034…075 y estrategia posterior Fase A.  
**Repository:** `lagartoJuancho/controlpyme-ai`  
**Default branch:** `develop`

Este documento materializa la configuración operativa de GitHub. No redefine producto, finanzas ni arquitectura.

## Milestones

| ID | Name | Outcome |
|---|---|---|
| M0 | Engineering Foundation | Paved path seguro, tenant-aware, auditable e idempotente para el primer Command financiero |
| M1 | Commercial & Cash-In Core | Sale → CxC → Collection → CashMovement → Commission |
| M2 | Expense & Cash-Out Core | Expense/CxP, Payment, Transfer y PartnerWithdrawal manuales |
| M3 | Documents, Invoices & Reconciliation | Document/Invoice/Reconciliation sin duplicar hecho económico ni dinero |
| M4 | Imports, Bank-First & Account Reconciliation | CashMovement puede existir antes de su explicación; conciliación de cuentas |
| M5 | Financial Corrections & Edge Cases | Correcciones, refunds, reversals y duplicates preservando historia |
| M6 | Obligations, Planning & Management View | Recurring, Tax, Commission settlement, Forecast, Dashboard, Review y Search |
| M7 | AI-Assisted Operations | AIProposal asistiva sobre Commands/Queries existentes, sin autoridad financiera |
| M8 | WhatsApp Channel | WhatsApp como adapter confiable del mismo dominio |
| M9 | MVP Production Readiness | Design acceptance, seguridad, observabilidad, DR, performance y release gate |

Milestones representan capacidades verificables, no fechas ni sprints.

## GitHub Project fields

| Field | Type / policy | Values |
|---|---|---|
| Status | Single select | Draft, Ready, In Progress, In Review, Blocked, Done |
| Milestone | GitHub milestone field | M0…M9 |
| Epic | Text, stable semantic ID | `EP-14-NNN`; native parent/sub-issue relation remains authoritative when available |
| Priority | Single select | P0, P1, P2, P3 |
| Risk | Single select | Critical, High, Normal, Low |
| Owner | Assignee/owner field | GitHub identity |
| Estimate | Number; **not active initially** | Enable only after an explicit estimation policy is adopted |

## Labels

### type
`type:epic`, `type:feature`, `type:bug`, `type:infra`, `type:test`, `type:refactor`, `type:docs`, `type:design`, `type:adr`

### area
`area:organization`, `area:access`, `area:parties`, `area:sales`, `area:expenses`, `area:treasury`, `area:documents`, `area:reconciliation`, `area:commissions`, `area:tax`, `area:planning`, `area:review`, `area:ai`, `area:imports`, `area:audit`, `area:whatsapp`, `area:web`, `area:platform`, `area:infra`

### risk
`risk:financial-integrity`, `risk:tenant-isolation`, `risk:migration`, `risk:concurrency`, `risk:external-provider`, `risk:ai-critical`, `risk:data-loss`

### needs
`needs:product-decision`, `needs:architecture-decision`, `needs:design`, `needs:financial-qa`, `needs:security-review`, `needs:provider-smoke`, `needs:manual-validation`

### gate
`gate:rls`, `gate:concurrency`, `gate:ai-eval`, `gate:performance`, `gate:dr`, `gate:multi-browser`

No se crea un label por baseline ID.

## Definition of Ready — implementable issue

Un issue solo puede estar `Ready` cuando cumple los 17 puntos de CPY-BASE-14:

1. identidad: título específico, Epic, Milestone, tipo, prioridad, áreas y dependencias;
2. objetivo observable;
3. in scope / out of scope;
4. baseline IDs concretos;
5. acceptance criteria observables + happy path;
6. casos negativos/conflictivos;
7. ownership/boundaries;
8. persistencia: source/projection, migration, constraints, índices, RLS, locking;
9. seguridad: actor, capabilities/scopes/step-up/Evidence access cuando aplique;
10. impacto financiero explícito: Sale/Expense, CxC, CxP, Cash, Commission, Tax, Forecast, Audit;
11. idempotencia/concurrencia;
12. Audit/Evidence;
13. API Query/Command/Preview/Confirm/errors/OpenAPI;
14. Web `SCR-*`/`D-UI-*`/`UI-ACT-*` y estados de interacción;
15. tests por capas;
16. dependencias resueltas;
17. ninguna decisión material abierta.

Ante una ambigüedad material, el issue deja de ser Ready y usa `needs:product-decision` o `needs:architecture-decision` según corresponda.

## Definition of Done — implementable issue

`Done` exige aceptación satisfecha, baseline respetada, tests verdes, property tests para invariantes críticas, migrations fresh/upgrade y RLS cuando aplique, cross-tenant tests, Audit correcto, idempotencia/concurrencia, contratos/OpenAPI actualizados, frontend sin optimistic financial truth, E2E crítico, requirements map actualizado, observabilidad y documentación duradera, y PR aprobado con required checks verdes.

## M0 dependency graph

```text
EP-14-001
  ↓
EP-14-002
  ↓
EP-14-003
  ├──────────────┐
  ▼              ▼
EP-14-004      EP-14-006
  └──────┬───────┘
         ▼
      EP-14-005
         ↓
      EP-14-007
```

## Repository rebaseline note

El contenido heredado del repositorio puede reflejar decisiones anteriores a CPY-BASE-13. Para la fase de ejecución, CPY-BASE-01…14 v0.1 es autoridad. EP-14-002 deberá alinear el repository/build/runtime con BASE-13; no se acepta conservar una tecnología anterior solo por existir en el repo.

No ejecutar migraciones de stack o código de producto dentro de EP-14-001.

## Bootstrap acceptance checklist

- [x] Milestones M0–M9 creados en GitHub
- [x] Project fields creados/configurados
- [x] Labels creados
- [x] Epics EP-14-001…007 creadas como issues reales (#1–#7)
- [x] Epic issue template versionado
- [x] Implementable issue template versionado
- [x] PR template versionado
- [x] CODEOWNERS versionado
- [x] `quality/requirements-map.yml` inicial versionado
- [x] ADR structure versionada
- [x] Agent/Cursor rules alineadas a CPY-BASE-14

Los dos primeros ítems requieren configuración de administración de GitHub; este archivo es el manifiesto canónico para aplicarla sin decisiones adicionales.

## Autonomous agent orchestration (issue #43)

See [AGENT_ORCHESTRATION_RUNBOOK.md](./AGENT_ORCHESTRATION_RUNBOOK.md).

After the orchestrator PR is merged, enable automation with exactly two manual repo settings (never paste secrets into chat/PR):

1. Actions secret `CURSOR_API_KEY`
2. Actions variable `CPY_AGENT_AUTOMATION_ENABLED=true`

Until both are set, agent workflows remain fail-closed / no-op.

## Evidencia administrativa — EP-14-001

Materialización aplicada contra `docs/governance/CURSOR_GITHUB_BOOTSTRAP_EXECUTION.md`. Sin secretos.

- Project: [ControlPyme AI — MVP Delivery](https://github.com/users/lagartoJuancho/projects/3) (PRIVATE, vinculado a `lagartoJuancho/controlpyme-ai`)
- Milestones nativos: **10/10** (`M0`…`M9`, títulos exactos, sin `due_on`)
- Epics M0 en Project: **7/7** (#1…#7, una vez cada una, milestone nativo `M0 — Engineering Foundation`)
- Status canónico: Draft, Ready, In Progress, In Review, Blocked, Done
- Fields: Epic (TEXT), Priority (P0–P3), Risk (Critical/High/Normal/Low); Estimate ausente
- #1 Status = In Progress; #2…#7 Status = Draft
- Priority, Risk y Owner de Project no inferidos en este bootstrap

## Bootstrap closeout — excepción de una sola vez

EP-14-001 creó la propia superficie de gobernanza que después exige la jerarquía normal `Epic → implementable Issue → PR`. Por ese bootstrap paradox, PR #8 materializó parte del scope antes de existir el child issue de closeout #9.

Esta excepción queda cerrada y **no puede reutilizarse** desde EP-14-002 en adelante. Todo trabajo posterior debe respetar DoR, estado `Ready`, issue implementable previo, tests/gates aplicables y PR antes de considerarse `Done`.

Evidencia de cierre:

- PR #8 merged en `develop` con commit `61a009f1622ca9b57842636ed7b5b6f671c9b2d6`.
- Materialización administrativa registrada por commit `8b56234bdf84241a30563978079e95075b0dccf1`.
- GitHub no permite self-approval nativo del PR por su autor; la revisión de conformidad se registra como evidencia sin falsificar estado `APPROVED`.
- `D-ARCH-404` puede considerarse `COVERED` por el requirements map y su revisión de gobernanza.
- `D-ARCH-405` permanece `PLANNED` porque su gate efectivo de CI/PR tiene ownership compartido y debe completarse dentro de EP-14-002.
