# CPY-BASE-14 — Roadmap, GitHub backlog y plan de implementación
## Versión 0.2 — Clarificación operativa de Design System y Claude Design

**Proyecto:** ControlPyme AI  
**Estado:** Cerrado para baseline inicial; clarificación operativa de diseño incorporada  
**Fecha:** 2026-09-11  
**Fuentes normativas:** CPY-BASE-01 a CPY-BASE-13 v0.1  
**Cobertura:** estrategia de implementación, milestones, épicas, vertical slices, dependencias, GitHub, reglas para agentes, quality gates y trazabilidad.

---

# 0. Propósito y estado

Este documento convierte CPY-BASE-01 a CPY-BASE-13 en un plan de implementación ejecutable sin redefinir las decisiones funcionales, financieras o arquitectónicas ya cerradas.

Su objetivo es establecer un puente explícito entre:

```text
Product & Architecture Baseline
→ Roadmap
→ Milestones
→ Epics
→ Issues Ready
→ Pull Requests
→ Quality Gates
→ Producto desplegable
```

CPY-BASE-14 no es una lista exhaustiva de todos los futuros issues de GitHub. Define la estructura y el contrato con el que ese backlog debe crearse y ejecutarse.

Se preservan como reglas estructurales:

> **evento económico ≠ documento ≠ movimiento de dinero**

> **IA propone → dominio valida → reglas deterministas ejecutan → operación queda registrada y auditada**

Y se mantienen las restricciones arquitectónicas de CPY-BASE-13:

1. una única verdad financiera operacional;
2. commit material no ambiguo;
3. fail-closed ante pérdida de autorización, aislamiento tenant, atomicidad, idempotencia o auditoría;
4. Web, WhatsApp e imports como adapters sobre el mismo dominio;
5. IA fuera del núcleo transaccional financiero;
6. historia y estado vigente coexistentes;
7. Document original, OCR/Transcript, AIProposal y hecho financiero separados;
8. contexto tenant obligatorio.

El rango final de decisiones de planificación de este documento es `D-PLAN-001` a `D-PLAN-085`.

> **Nota v0.2:** se amplía la operativa de `D-PLAN-007`, `D-PLAN-030`, `D-PLAN-080` y `EP-14-028` para fijar el flujo Design System → Claude Design → especificación → implementación. No se crean ni renumeran decisiones normativas; el rango `D-PLAN-001…085` permanece estable.

---

# 1. Principios de planificación

## D-PLAN-001 — Implementar por vertical slices financieros

La implementación no se organizará como “backend completo → frontend completo → tests”. Cada capacidad material debe atravesar, según corresponda:

```text
Domain
→ Application Command/Query
→ Persistence
→ Authorization/RLS
→ Audit
→ API
→ Web
→ Tests
```

Y, cuando aplique:

```text
Evidence / Document
AIProposal
Reconciliation
Worker
WhatsApp
```

La unidad de valor es un comportamiento financiero verificable de punta a punta.

## D-PLAN-002 — Infraestructura mínima primero; plataforma abstracta, no

Antes del primer flujo financiero deben existir las foundations obligatorias: repositorio, modular monolith, PostgreSQL, migrations, `TenantDbContext`, RLS, Identity/Access, Money, Clock, IDs, transaction boundary, idempotency, Audit, Outbox, API foundation, Web shell, CI/CD, staging y observabilidad mínima.

No se construyen frameworks genéricos o plataformas especulativas sin una necesidad concreta del roadmap.

## D-PLAN-003 — Core financiero precede IA y WhatsApp

Orden semántico:

```text
reglas deterministas
→ Commands financieros
→ Web estructurada
→ Documents/Reconciliation
→ Planning/Review
→ IA asistiva
→ WhatsApp
```

Foundations técnicas de IA/WhatsApp pueden adelantarse, pero no se habilitan operaciones materiales hasta existir los Commands y reglas deterministas correspondientes.

## D-PLAN-004 — Un Command material se implementa completo

Un Command financiero material incluye en la misma unidad de trabajo necesaria:

- autorización;
- validación;
- locking/concurrencia;
- idempotencia;
- transacción;
- todos los hechos obligatorios;
- Audit;
- Outbox cuando corresponda;
- respuesta solo después del commit.

No se aceptan estados intermedios en los que el usuario reciba éxito pero falte una consecuencia financiera obligatoria.

## D-PLAN-005 — Seguridad, tenancy y auditoría no se posponen

Cada vertical slice incorpora desde el primer merge:

- autorización;
- aislamiento tenant;
- RLS cuando corresponda;
- Audit material;
- idempotencia en entradas reintentables.

No constituyen una fase de endurecimiento posterior.

## D-PLAN-006 — No construir las 80 pantallas antes del dominio

Las vistas definidas en CPY-BASE-09 se implementarán en relación con los vertical slices que las vuelven funcionalmente verdaderas. No se construirá primero una carcasa visual completa con datos simulados que obligue después al dominio a adaptarse a una semántica accidental.

## D-PLAN-007 — Claude Design trabaja en paralelo

Claude Design puede trabajar desde etapas tempranas usando CPY-BASE-08/09 y los vertical slices cuya semántica ya esté suficientemente estabilizada. No se espera a M9 para diseñar ni se delega el diseño visual a los agentes de implementación.

Antes de abrir de forma general issues de frontend que requieran decisiones visuales materiales, se realizará un **UI Foundation & Product Design Handoff** con esta secuencia:

1. consolidar para la superficie afectada los requisitos funcionales, estados, permisos, certeza, drill-down y acciones ya definidos en BASE-08/09 y en los vertical slices implementados o estabilizados;
2. definir con Claude Design el **Design System de ControlPyme AI** —tipografía, escala y spacing, grid, tokens, colores semánticos, tratamiento de importes, tablas, formularios, badges/estados, alerts, empty/loading/error/processing states, modales/drawers y patrones de auditoría, conciliación y trazabilidad—;
3. validar el sistema visual sobre un conjunto pequeño pero representativo de superficies, preferentemente shell/navegación, Dashboard y al menos un patrón operativo con listado/detalle/formulario complejo;
4. preparar briefs de diseño pantalla por pantalla, con los IDs normativos y contratos de interacción correspondientes;
5. iterar el diseño visual en Claude Design hasta obtener una referencia aceptada;
6. convertir la referencia aprobada en especificaciones implementables: componentes, tokens, variantes, estados, responsive behavior, interacción, accesibilidad y criterios de aceptación;
7. recién entonces abrir/refinar los issues de frontend para Cursor/agentes, de modo que implementen el diseño aprobado en lugar de inventar uno localmente.

Claude Design puede decidir presentación visual, composición y sistema de diseño, pero no redefinir:

- `SCR-*`;
- `D-UI-*`;
- `UI-ACT-*`;
- reglas financieras;
- permisos;
- estados;
- certeza;
- autoridad de datos.

Esta secuencia no bloquea Domain/Application ni la implementación backend de un vertical slice. Sí actúa como gate de `Ready` para los issues de frontend cuya resolución dependa de decisiones visuales o de interacción todavía no especificadas.

## D-PLAN-008 — Milestones representan capacidades verificables, no fechas

Los milestones iniciales no equivalen a semanas ni sprints. Representan estados funcionales verificables del producto.

Las fechas y estimaciones podrán añadirse cuando exista un backlog suficientemente refinado y datos reales de ejecución.

## D-PLAN-009 — Cada milestone debe poder desplegarse a staging

Un milestone no se considera integrado si solo funciona localmente. Sus vertical slices deben poder desplegarse y validarse en staging con la semántica de producción.

## D-PLAN-010 — Quality gates acumulativos

Cada milestone hereda los gates de los anteriores. Seguridad, RLS, idempotencia, Audit, migrations y testing no se reinician ni se posponen al final.

## D-PLAN-011 — Un agente implementa decisiones; no las inventa

Los futuros issues deben proporcionar suficiente contexto para que Cursor u otro agente pueda decidir detalles técnicos locales, pero no reglas de producto, finanzas, estados, permisos, ownership o automatización.

## D-PLAN-012 — Stop condition para decisiones implícitas

Si durante la implementación aparece una ambigüedad que afecta:

- regla financiera;
- authority/source of truth;
- estado funcional;
- permisos;
- ownership de módulo;
- doble contabilización;
- conciliación;
- correcciones/reversos;
- confirmación humana;
- autonomía IA;
- contradicción con baseline;

el scope afectado se bloquea como `needs:product-decision` o `needs:architecture-decision`.

## D-PLAN-013 — La épica representa un resultado vertical, no ownership exclusivo de módulo

Una Epic puede coordinar trabajo en varios módulos sin alterar su ownership arquitectónico.

Ejemplo: `EP-14-010` puede requerir `CollectionSaleAllocation`, pero la Allocation sigue perteneciendo a Reconciliation. Una Epic define un resultado; no concede permiso para escribir internals de otro módulo.

---

# 2. Jerarquía GitHub y unidad de planificación

La jerarquía inicial será:

```text
MVP
→ Milestone
→ Epic (GitHub Issue real)
→ Implementable Issue
→ Pull Request
```

Las Epics son issues reales y contienen objetivo, scope, out-of-scope, dependencias, IDs de baseline, vertical slices, gates y child issues.

Los issues implementables serán la unidad entregable a Cursor/agentes.

---

# 3. Vertical slices canónicos

Los siguientes slices actúan como escenarios integradores del roadmap.

| ID | Vertical slice | Resultado esencial |
|---|---|---|
| `VS-01` | Crear Sale manual | Sale → CxC correcta → Audit; Caja sin cambio |
| `VS-02` | Collection parcial | Collection → CashMovement → CxC ↓ → Commission proporcional |
| `VS-03` | Crear Expense manual | Expense → CxP correcta → Audit; Caja sin cambio |
| `VS-04` | Payment parcial | Payment → CashMovement → CxP ↓ |
| `VS-05` | AccountTransfer | 2 CashMovements; Caja consolidada sin cambio |
| `VS-06` | Document → Invoice → Reconciliation | documentación sin duplicar hecho económico ni dinero |
| `VS-07` | Bank movement first | CashMovement existente → clasificación posterior sin duplicar Caja |
| `VS-08` | Account reconciliation | saldo observado ≠ calculado; diferencia visible y resoluble |
| `VS-09` | Correcciones | writeoff/refund/reversal/duplicate preservando historia |
| `VS-10` | Recurring | occurrence → materialización → Forecast sin doble conteo |
| `VS-11` | Tax/Commission obligations | obligación → Payment → Caja; estimate/confirmed sin duplicación |
| `VS-12` | Dashboard/Forecast | KPI → drill-down a hechos concretos |
| `VS-13` | AI Proposal Web | input no estructurado → Proposal → Preview → Confirm → Command |
| `VS-14` | WhatsApp Sale | mensaje → Proposal → confirmación → misma Sale canónica |
| `VS-15` | WhatsApp bank-first | CashMovement existente → imputación → `Caja: sin cambio` |

---

# 4. Milestones

## M0 — Engineering Foundation

**Resultado:** existe un paved path seguro, tenant-aware, auditable e idempotente para implementar el primer Command financiero.

### EP-14-001 — Delivery governance, baseline traceability y GitHub conventions

**Objetivo:** establecer el contrato operativo de desarrollo.

**Incluye:**

- convenciones GitHub;
- issue/PR templates;
- CODEOWNERS;
- labels y Project fields;
- estructura ADR;
- `quality/requirements-map.yml`;
- reglas para agentes;
- DoR/DoD;
- política `needs:product-decision`.

**Fuera de alcance:** issues funcionales completos, fechas, sprints y decisiones de producto nuevas.

**Dependencias:** ninguna.

**Gate:** un nuevo issue puede expresar `baseline → comportamiento → tests → DoD` sin ambigüedad.

### EP-14-002 — Repository, build, CI/CD y developer environment

**Objetivo:** crear el repositorio ejecutable y reproducible según CPY-BASE-13.

**Incluye:**

```text
apps/web
apps/api
apps/worker
apps/scheduler
packages/contracts
packages/shared-kernel
packages/config
packages/observability
backend/<modules>
tests
evals
performance
infra
```

Más TypeScript strict, pnpm/Turborepo, lint/format, architecture rules, test runner, build, local env, GitHub Actions, artefactos inmutables, OIDC AWS y deployment mínimo a staging.

**Gate:** checkout limpio → install → lint → typecheck → tests → build; CI reproduce el mismo camino.

### EP-14-003 — PostgreSQL, schemas, migrations y persistence foundation

**Objetivo:** establecer PostgreSQL como autoridad transaccional y una disciplina segura de migrations.

**Incluye:**

- PostgreSQL 18;
- Drizzle + `pg`;
- schemas por ownership;
- PK/FK y tenant-safe FKs;
- `workspace_id`;
- Money en minor units (`BIGINT`);
- rates/IVA en `NUMERIC`;
- índices tenant-aware;
- locking primitives;
- migrations versionadas;
- Testcontainers PostgreSQL real;
- migration fresh/upgrade testing.

**Fuera de alcance:** crear anticipadamente todas las tablas futuras o introducir sharding.

**Gate:** migrations desde DB vacía y desde versión previa, precisión monetaria preservada y constraints tenant-safe verificables.

### EP-14-004 — Identity, sessions, Access, tenancy, RLS y authorization

**Objetivo:** impedir que cada feature implemente su propio modelo de seguridad.

**Incluye:**

- WorkOS AuthKit;
- User/Membership;
- workspace context;
- roles `ADMIN`, `OPERATOR`, `SELLER`, `OWNER`;
- capabilities/scopes;
- ActorContext;
- sesión opaca server-side;
- MFA/step-up;
- CSRF/CSP foundation;
- `TenantDbContext`;
- `SET LOCAL app.workspace_id`;
- RLS;
- runtime DB role sin ownership/BYPASSRLS;
- tests adversariales cross-tenant.

**Gate:** recursos de otro workspace no pueden leerse ni mutarse incluso si una query application-level olvida el filtro tenant.

### EP-14-005 — Command runtime: transactions, locking, idempotency y outbox

**Objetivo:** crear el patrón único de ejecución de mutaciones materiales.

**Flujo estándar:**

```text
request
→ authenticate
→ ActorContext
→ authorize
→ TenantDbContext
→ claim idempotency
→ load/lock
→ domain validation
→ persist facts
→ Audit
→ Outbox
→ commit
→ response
```

**Incluye:** `command_id`, `correlation_id`, `causation_id`, `Idempotency-Key`, fingerprint, result replay, conflict de same-key/different-payload, locking, retry técnico controlado, Transactional Outbox y consumer idempotency foundation.

**Gate:** doble click, retry, timeout, rollback y concurrencia nunca producen un éxito parcial ni una realidad financiera duplicada.

### EP-14-006 — Financial Audit, correlation y Evidence foundation

**Objetivo:** que toda mutación material futura pueda explicar procedencia y causalidad desde el primer día.

**Incluye:** `AuditEvent`, append-oriented semantics, ordinal, actor, channel, command/correlation/causation, before/after semántico, schema/rule version, Evidence identity y typed link primitives.

**No incluye:** object storage y lifecycle documental completo, que pertenecen a EP-14-014.

**Gate:** una mutación de prueba puede reconstruir actor, workspace, command, canal, before/after, causa, Evidence y orden lógico sin usar logs como fuente de verdad.

### EP-14-007 — API contracts y Web application foundation

**Objetivo:** fijar el camino estándar navegador → Application Layer.

**Backend:** `/api/v1`, HTTP JSON, Zod, errores estables, correlation, idempotency, Preview/Confirm, OpenAPI, generated TS client, pagination/filter conventions.

**Frontend:** React/Vite, TanStack Router/Query, React Hook Form, Zod, TanStack Table, Tailwind/shadcn foundation, authenticated shell, server-state boundaries y navegación compatible con BASE-08/09.

**Gate:** SPA autenticada en staging puede ejecutar `login → query → preview → confirm idempotente → refetch`, sin optimistic financial truth.

## D-PLAN-014 — M0 no termina por “tener infraestructura desplegada”

M0 requiere conjuntamente:

| Área | Gate |
|---|---|
| Repo | build reproducible |
| Arquitectura | dependency rules activas |
| DB | migrations probadas |
| Tenancy | RLS adversarial |
| Auth | sesiones/roles/scopes |
| Commands | transaction/idempotency framework |
| Audit | same-commit audit demostrado |
| API | OpenAPI generado |
| Web | shell autenticado |
| CI | PR gate funcionando |
| Staging | deployment reproducible |
| Security | scans básicos activos |

---

## M1 — Commercial & Cash-In Core

**Resultado:** primer ciclo financiero completo de ingresos sin dependencia de Invoice.

```text
Sale
→ Receivable derivada
→ Collection
→ CollectionSaleAllocation
→ CashMovement
→ SalesCommission
```

### EP-14-008 — Organization, Parties y configuración base

**Incluye:** Workspace/Company, moneda base, timezone, identificación fiscal mínima, `Party + roles económicos`, Customer, Supplier, Seller, Partner, vínculo opcional Seller↔User, porcentaje de Comisión y configuración Web mínima.

**Gate:** workspace real configurado con Company, Admin, Seller, Customer, Supplier, Partner y aislamiento correcto.

### EP-14-009 — Sales y Receivables

**Incluye:** Sale aggregate, Customer, Seller, descripción, fecha, neto, IVA, total, vencimiento, expected cash date, snapshot de commission rate, lista/detalle, CxC derivada, estados de facturación/cobro y Audit.

**Regla:** Sale confirmada aumenta vendido/CxC; Caja y Commission generada permanecen sin cambio.

**No incluye:** Invoice, Documents, Collection, writeoff o IA.

**Slice:** `VS-01`.

### EP-14-010 — Treasury: Collections, CashMovement y balances

**Incluye:** FinancialAccount, `incluida_en_caja`, opening balance auditado, Collection nueva/parcial/no imputada, CashMovement entrante, balance derivado y `CollectionSaleAllocation` mediante contrato de Reconciliation.

**Reglas:**

- Collection confirmada mueve Caja;
- solo Allocation reduce CxC;
- Collection no imputada puede generar customer credit/pending allocation;
- Collection no imputada no genera Commission;
- reconciliation posterior no crea otro CashMovement.

**Slice:** `VS-02`; foundation para `VS-07`.

### EP-14-011 — Commission generation

**Incluye:** SalesCommission persistida por incremento causal, Seller/Sale/Collection/Allocation, neto reconocido, rate snapshot, rule version, saldo y consultas explicables.

**Regla acumulativa:** la Comisión objetivo depende del porcentaje acumulado cobrado de la Sale y el último parcial debe cerrar exactamente contra `neto × rate`.

**Gate:** Collection sin Allocation → Commission 0; cobro 100 % → Comisión total exacta.

## D-PLAN-015 — El primer financial integrity gate se activa en M1

M1 debe demostrar:

```text
Sale
→ CxC
→ Collection
→ Allocation
→ CashMovement
→ Commission
→ Audit
```

con parciales, idempotencia, RLS, rollback y concurrencia correctos.

---

## M2 — Expense & Cash-Out Core

**Resultado:** representación manual completa de salidas, obligaciones, transferencias y retiros.

### EP-14-012 — Expenses y Payables

**Incluye:** Expense, Supplier, Category, neto/IVA/total, fecha económica, vencimiento, expected payment date, lista/detalle, CxP derivada, estados y Audit.

**Regla:** Expense reconoce gasto/CxP pero no mueve Caja.

**Slice:** `VS-03`.

### EP-14-013 — Payments, Transfers y PartnerWithdrawals

**Payment:** Payment nuevo/parcial/no imputado, `PaymentExpenseAllocation`, CashMovement saliente, reducción CxP y supplier credit cuando corresponda.

**AccountTransfer:** `AccountTransfer + CashMovement OUT + CashMovement IN + Audit` atómicos; consolidado sin cambio.

**PartnerWithdrawal:** salida real de Caja separada de gasto operativo.

**Slices:** `VS-04`, `VS-05` y retiro monetario específico.

## D-PLAN-016 — Al terminar M2 ya existe un ledger operativo manual de Caja

Por Web puede representarse correctamente:

- Ventas/CxC/Cobros/Comisiones generadas;
- Gastos/CxP/Pagos;
- Transferencias;
- Retiros;
- Cuentas/Movimientos/Saldos.

No implica MVP completo, pero sí una realidad monetaria manual explicable.

---

## M3 — Documents, Invoices & Reconciliation

## D-PLAN-017 — Reconciliation y Review nacen incrementalmente

Reconciliation ya participa en M1/M2 mediante Allocations monetarias. M3 consolida la conciliación documental. Review también nace progresivamente: documental en M3, monetaria en M4, excepciones en M5 y experiencia transversal en M6.

## D-PLAN-018 — Documentos funcionales antes que automatización documental

M3 debe operar sin LLM:

```text
upload
→ Document/Evidence
→ revisión humana
→ Invoice estructurada
→ Reconciliation
```

OCR/IA/matching asistido se incorporan después.

### EP-14-014 — Documents, storage y Evidence lifecycle

**Incluye:** StoredBlob, Document, Evidence, typed links, upload Web, object storage privado, quarantine, SHA-256, MIME/metadata, malware fail-closed, lifecycle, autorización, URLs temporales, integridad, supersession/duplicate e historial.

**Regla:** Document original permanece separado de OCR/Proposal/hecho financiero.

### EP-14-015 — Invoices y document processing

**Incluye:** Invoice emitida/recibida, número, fecha, emisor/receptor, identificaciones fiscales, neto, IVA, total, Document origen, corrección auditada, estado de asignación/discrepancia y creación manual estructurada.

**Regla:** Invoice sola no crea Sale, Expense, CxC, CxP ni CashMovement.

### EP-14-016 — Reconciliation y typed Allocations

Consolida:

- `InvoiceSaleAllocation`;
- `InvoiceExpenseAllocation`;
- `CollectionSaleAllocation`;
- `PaymentExpenseAllocation`;
- Reconciliation decisions;
- validación de límites/compatibilidad;
- parcial/N:M;
- replacement/supersession;
- motivos, Evidence y Audit.

No existe `GenericAllocation` libre ni FK simplificadora que elimine el modelo N:M.

## D-PLAN-019 — M3 cierra la separación tridimensional fundamental

Debe quedar demostrado:

```text
evento económico ≠ documento ≠ dinero
```

para ingresos y egresos.

---

## M4 — Imports, Bank-First & Account Reconciliation

### EP-14-017 — Imports y bank-movement-first

**Incluye:** ImportBatch, ImportItem, CSV/XLSX Web, parsing, mapping, preview, errores por fila, external identity, fingerprints, deduplicación técnica, processing durable y contrato con Treasury para crear/reutilizar CashMovement.

**Regla:** Imports no crea Caja directamente; reimportar la misma realidad técnica no duplica movimiento, pero similitud importe/fecha no elimina dos movimientos reales.

### EP-14-018 — Account reconciliation y monetary Review

**Incluye:** AccountBalanceObservation, saldo calculado, observado y diferencia, corte, movimientos sin clasificar, clasificación CashMovement→Collection/Payment/Transfer, Review monetaria y posibles duplicados.

**Regla bank-first:** CashMovement puede existir primero; clasificarlo después modifica CxC/CxP/Commission según relación, pero Caja no vuelve a cambiar.

**Slices:** `VS-07`, `VS-08`.

## D-PLAN-020 — Después de M4 Caja no depende de conocer la explicación económica

Es válido conocer que el dinero existe y todavía no saber qué operación lo explica. La falta de clasificación no borra realidad monetaria ni autoriza inventar una Sale/Expense.

---

## M5 — Financial Corrections & Edge Cases

### EP-14-019 — Financial corrections, reversals, refunds y duplicates

**Objetivo:** que la realidad financiera pueda corregirse sin destruir historia.

**Incluye familias tipadas:**

- SaleAdjustment;
- ReceivableWriteOff;
- ExpenseAdjustment;
- Refund;
- SupplierRefund;
- MonetaryReversal;
- CashAdjustment;
- CommissionAdjustment;
- corrección/replacement de Allocations/Reconciliations;
- notas de crédito como documentos correctivos;
- duplicate/superseded representation;
- rounding adjustment.

**Principios:**

- corregir ≠ borrar;
- EconomicAdjustment no mueve Caja;
- Refund crea dinero nuevo opuesto, sin negar que la operación original fue real;
- MonetaryReversal mantiene original + compensatorio y reabre posiciones;
- writeoff reduce CxC sin crear Cobro ficticio;
- resolución de duplicado de representación no crea compensación monetaria ficticia;
- CashAdjustment es explícito y excepcional, nunca edición directa del saldo.

**Slice:** `VS-09`.

## D-PLAN-021 — M5 es gate de robustez financiera, no “features avanzadas”

M5 es parte obligatoria del MVP porque un sistema financiero real debe sobrevivir a errores, devoluciones, chargebacks, duplicados y correcciones históricas.

---

## M6 — Obligations, Planning & Management View

### EP-14-020 — Recurring expenses

**Incluye:** RecurringExpense, RecurringOccurrence, scheduler, importe/fecha esperada, estados prevista/requiere revisión/materializada/omitida, vínculo a Expense e historial.

**Regla:** alcanzar la fecha no crea automáticamente Expense. Materializar reemplaza la occurrence estimada en Forecast; nunca se cuentan ambos.

**Slice:** `VS-10`.

### EP-14-021 — Tax

**Incluye:** TaxEstimate como projection; TaxObligation como hecho confirmado; TaxAdjustment; PaymentTaxAllocation; período, concepto, importe, vencimiento, Evidence y saldo.

**Regla:** estimate equivalente deja de reservar cuando existe obligación confirmada; ambos no se suman.

### EP-14-022 — Commission settlement y adjustments

**Incluye:** pendientes por Seller, Payment de Comisión, `PaymentCommissionAllocation`, pagos parciales/múltiples, settlement, CommissionAdjustment y saldo a recuperar/compensar.

**Regla:** pagar Comisión mueve Caja y reduce obligación de Comisión; no modifica Sale/CxC/Cobrado.

### EP-14-023 — Planning, Cash availability y Forecast

**Métricas:**

```text
Caja actual
Caja comprometida confirmada
Caja libre confirmada = Caja actual - compromisos confirmados
Caja libre estimada 30d = Caja actual - compromisos - reservas estimadas 30d
```

Cobros futuros no se suman a “libre hoy”.

**Forecast:** 90 días, clases `FC-1…FC-4`, expected cash date, 30/60/90, saldo inicial, curva, primera fecha negativa, vencidos/sin fecha/fuera de curva y anti-double-counting.

**Reglas:**

- CxC vencida sin nueva expected date no se proyecta automáticamente hoy;
- obligación vencida se considera exigible;
- obligation sin fecha sigue comprometida aunque no se ubique correctamente en curva;
- real sustituye futuro;
- Transfer interna no cambia consolidado.

### EP-14-024 — Dashboard, Review, Search y drill-down

**Dashboard:** Caja, Ventas, Gastos, Comisiones, Impuestos, Socios y Forecast.

**Review transversal:** causas documentales, monetarias, conciliación, planificación y excepciones. Un item desaparece cuando desaparece su causa; no existe un simple `marcar resuelto` desconectado del dominio.

**Search:** búsqueda autorizada por Party, Invoice, referencia, descripción, importe, ID o Document.

**Drill-down:** todo KPI material debe poder navegar hasta hechos, relaciones, CashMovements, Evidence y Audit.

**Slice:** `VS-12`.

## D-PLAN-022 — M6 constituye el primer “ControlPyme manualmente completo”

Al terminar M6 un Administrador puede operar por Web Ventas, Facturas, Cobros, Gastos, Pagos, Caja, Imports, Reconciliation, Correcciones, Recurring, Commissions, Tax, Partners, Forecast, Dashboard, Review y Documents aun con IA y WhatsApp deshabilitados.

---

## M7 — AI-Assisted Operations

## D-PLAN-023 — La infraestructura IA puede comenzar antes de M7, pero M7 se acepta después de M6

AIGateway, schemas, ProcessingRun, AIProposal y workers pueden adelantarse. Las capabilities operativas solo se consideran completas cuando trabajan sobre Commands/Queries/projections estabilizados.

## D-PLAN-024 — WhatsApp Foundation puede adelantarse, pero las operaciones financieras se habilitan progresivamente

Webhook, Inbox, identity y media pueden prepararse antes. Un flujo financiero de WhatsApp solo se habilita si ya existen Command, AI capability, permissions, Preview, idempotency, Audit y E2E correspondientes.

## D-PLAN-025 — EP-14-028 Claude Design es transversal y no forma un dominio de implementación

Diseño no bloquea Domain/Application ni puede redefinir semántica.

## D-PLAN-026 — EP-14-029 es transversal aunque su gate definitivo pertenezca a M9

Observabilidad, seguridad, backups y recuperabilidad avanzan desde M0; M9 demuestra que el conjunto cumple las garantías para producción.

### EP-14-025 — AI Platform y AIProposal lifecycle

**Incluye:** AIGateway, provider adapters, Capability Registry, Schema Registry, ProcessingRun, AIProposal versionada, provenance/confidence/criticity/candidates, abstention, revalidation, natural-language Query Contracts, feature flags, kill switch y fallbacks.

**Reglas:**

- Domain no conoce proveedor/modelo;
- outputs operacionales estructurados y versionados;
- Preview financiero calculado por dominio;
- IDs/candidatos server-side y scope-aware;
- no SQL generado por LLM contra producción;
- no generic financial write tools;
- IA caída no bloquea Web manual.

### EP-14-026 — AI financial capabilities y evals

Capabilities iniciales:

- InterpretSaleMessage;
- InterpretExpenseMessage;
- ClassifyDocument;
- ExtractInvoice;
- entity resolution;
- Invoice↔Sale/Expense matching;
- financial question interpretation.

Cada capability mantiene dataset, métricas, thresholds versionados, baseline/candidate model, acceptance policy, fixtures, staging smoke, fallback y feature flag.

## D-PLAN-027 — Ninguna capability entra a producción sin acceptance policy propia

No existe una accuracy global suficiente para todas las capacidades. Deben evaluarse schema validity, critical-field accuracy, entity resolution, ranking, abstention, false-confident rate, hallucinated IDs u otras métricas específicas.

Los thresholds se calibran con datasets reales y no se inventan en esta baseline.

## D-PLAN-028 — M7 termina por utilidad asistiva demostrada, no por “tener OpenAI conectado”

Debe funcionar:

```text
input desestructurado
→ Proposal correcta o abstención
→ Preview determinista
→ confirmación
→ Command existente
→ Audit
```

Y con IA apagada, Web sigue operativa.

---

## M8 — WhatsApp Channel

### EP-14-027 — WhatsApp Channel

**Adapter:** Meta WhatsApp Cloud API directa.

**Webhook mínimo:** verificar autenticidad → deduplicar → persistir Inbox → enqueue → responder.

**Identity:** sender externo → WhatsAppIdentity → User → Membership → Workspace → role/scope; desconocido fail-closed.

**WAInteraction:** contexto persistido, orden/concurrencia controlados, 30 minutos para referencias implícitas y hasta 7 días para reanudar Proposal pendiente con revalidación.

**Media:** PDF/JPEG/PNG/audio; copiar rápidamente a object storage propio. CSV/XLSX quedan Web-only.

**Flujos MVP:** Sale, Expense, Collection, Payment, Invoice/Document, consultas financieras y bank-first simple.

**Confirmación:** toda operación financiera interpretada requiere confirmación explícita en MVP.

**Multiintención:** operaciones materiales distintas se confirman secuencialmente, nunca mediante `Confirmar todo`.

**Proposal focus:** una confirmación corta se vincula exactamente a Proposal/version/actor/operación.

**Handoff Web:** N:M complejo, diferencias materiales, correcciones, reversos, writeoffs, CashAdjustment, configuración e imports complejos.

**Receipt:** solo post-commit.

**Slices:** `VS-14`, `VS-15`.

## D-PLAN-029 — WhatsApp está terminado cuando es un adapter confiable del mismo producto

Misma operación por Web y WhatsApp debe producir hechos, cálculos, permisos, estados, Audit, CashMovement e idempotencia equivalentes. Solo cambia la experiencia de interacción.

---

## M9 — MVP Production Readiness

### EP-14-028 — Claude Design integration y frontend visual acceptance

**Input canónico:** BASE-08/09, 80 `SCR-*`, `D-UI-*`, `UI-ACT-*`, roles, estados, certainty, drill-down, loading/error/processing, responsive requirements y contratos funcionales de los vertical slices estabilizados.

**Ejecución incremental:** esta Epic no comienza al final del producto. Su trabajo se activa antes de la implementación visual relevante y se organiza en cinco bloques:

1. **UI Foundations / Design System:** identidad visual operativa, tipografía, spacing/grid, design tokens, colores semánticos, iconografía, tratamiento monetario y patrones base;
2. **componentes y patrones financieros:** navegación, tablas, filtros, formularios, importes, estados, alerts, dialogs/drawers, evidencias, conciliación, audit trail, certainty y Preview;
3. **pilot screens:** shell/navegación + Dashboard + superficies representativas de listado/detalle/formulario para validar el sistema antes de escalarlo;
4. **screen design coverage:** briefs y diseños por pantalla, priorizados según los vertical slices que van entrando a frontend;
5. **implementation handoff:** especificación suficientemente precisa para convertir cada diseño en issues frontend sin delegar decisiones visuales materiales al agente implementador.

El Design System debe existir **antes o junto con las primeras 2–3 pantallas representativas**, y esas pantallas funcionan como prueba del propio sistema visual. No se construirá primero un frontend completo con estilos ad hoc para consolidarlo después.

**Entregables:** design foundations, design tokens, component inventory y variantes, financial semantic patterns, estados y responsive rules, screen briefs, screen coverage, prototipos/referencias aceptadas y mapping `SCR → design → implementation`.

**Acceptance:** responsive, WCAG AA, multi-browser, visual regression, no ocultar negativos, certainty no dependiente solo del color, Preview financiero comprensible, consistencia contra el Design System y QA humana para UX financiera material.

## D-PLAN-030 — Design handoff se valida contra IDs, no solamente contra screenshots

Todo artefacto de diseño debe mapearse a IDs funcionales estables. El handoff no se considera completo con screenshots aisladas: debe incluir los tokens/componentes utilizados, variantes y estados, comportamiento responsive, interacción, accesibilidad y criterios de aceptación necesarios para que la implementación reproduzca la intención aprobada sin reinterpretarla.

### EP-14-029 — Observability, Security, DR y Release Readiness

**Observability:** OpenTelemetry para HTTP, Commands, PostgreSQL, Outbox, SQS/jobs, IA, Meta y OCR/STT; correlation end-to-end; logs/metrics/traces separados de Financial Audit; `/live` y `/ready`; projection freshness y FinancialIntegrityMonitor sin autocorrección.

**Security:** OWASP ASVS 5 Level 2, RLS adversarial, authorization, sessions/MFA, CSRF/CSP/SSRF, uploads/malware, secrets, encryption, webhook auth, rate limiting, export controls, data classification y SecurityAuditEvent.

**Supply chain:** artefactos inmutables, no `latest`, CodeQL/dependency/secret/Trivy/IaC/ZAP según corresponda.

**Performance:** `MVP-LOAD-PROFILE-v1`, al menos 2× del pico esperado aprobado; targets NFR de BASE-13.

**DR:** PostgreSQL PITR continuo 35d, backups lógicos diarios, object storage versionado/replicado, RPO DB ≤5m, RPO documental regional ≤15m, RTO ≤4h, runbooks y restore drills.

**Release:** pipeline completo, Release Candidate gate y promoción del mismo artefacto/digest aprobado.

## D-PLAN-031 — Feature complete ≠ MVP terminado

El MVP requiere conjuntamente:

```text
feature complete
+ financial integrity complete
+ security complete
+ operational readiness complete
+ design acceptance complete
+ restore proven
```

## D-PLAN-032 — Un milestone se considera terminado por integración demostrada

Requiere:

1. Epics obligatorias cerradas;
2. blockers resueltos;
3. vertical slices E2E;
4. requirements-map actualizado;
5. migrations validadas;
6. tests/gates verdes;
7. RLS/Audit/idempotencia cuando aplique;
8. staging validado;
9. documentación relevante actualizada.

## D-PLAN-033 — MVP terminado requiere producto, integridad, seguridad, UX, IA, WhatsApp, operación y release

M0–M9 deben estar cerrados, critical requirements cubiertos, golden scenarios verdes, security/DR/performance aprobados, Claude Design integrado, AI evals aceptadas, WhatsApp robusto y Release Candidate gate completo.

---

# 5. Catálogo consolidado de Epics

| ID | Epic | Milestone |
|---|---|---|
| `EP-14-001` | Delivery governance, baseline traceability y GitHub conventions | M0 |
| `EP-14-002` | Repository, build, CI/CD y developer environment | M0 |
| `EP-14-003` | PostgreSQL, schemas, migrations y persistence foundation | M0 |
| `EP-14-004` | Identity, sessions, Access, tenancy, RLS y authorization | M0 |
| `EP-14-005` | Command runtime: transactions, locking, idempotency y outbox | M0 |
| `EP-14-006` | Financial Audit, correlation y Evidence foundation | M0 |
| `EP-14-007` | API contracts y Web application foundation | M0 |
| `EP-14-008` | Organization, Parties y configuración base | M1 |
| `EP-14-009` | Sales y Receivables | M1 |
| `EP-14-010` | Treasury: Collections, CashMovement y balances | M1 |
| `EP-14-011` | Commission generation | M1 |
| `EP-14-012` | Expenses y Payables | M2 |
| `EP-14-013` | Payments, Transfers y PartnerWithdrawals | M2 |
| `EP-14-014` | Documents, storage y Evidence lifecycle | M3 |
| `EP-14-015` | Invoices y document processing | M3 |
| `EP-14-016` | Reconciliation y typed Allocations | M3 |
| `EP-14-017` | Imports y bank-movement-first | M4 |
| `EP-14-018` | Account reconciliation y monetary Review | M4 |
| `EP-14-019` | Financial corrections, reversals, refunds y duplicates | M5 |
| `EP-14-020` | Recurring expenses | M6 |
| `EP-14-021` | Tax | M6 |
| `EP-14-022` | Commission settlement y adjustments | M6 |
| `EP-14-023` | Planning, Cash availability y Forecast | M6 |
| `EP-14-024` | Dashboard, Review, Search y drill-down | M6 |
| `EP-14-025` | AI Platform y AIProposal lifecycle | M7 |
| `EP-14-026` | AI financial capabilities y evals | M7 |
| `EP-14-027` | WhatsApp Channel | M8 |
| `EP-14-028` | Claude Design integration y frontend visual acceptance | Transversal / M9 gate |
| `EP-14-029` | Observability, Security, DR y Release Readiness | Transversal / M9 gate |

---

# 6. Dependency graph y critical path

## Dependencias macro

```text
EP-14-001 Governance
      ↓
EP-14-002 Repo/CI
      ↓
EP-14-003 Persistence
      ├──────────────┐
      ▼              ▼
EP-14-004 Access   EP-14-006 Audit foundation
      └──────┬───────┘
             ▼
      EP-14-005 Command runtime
             │
             ▼
      EP-14-007 API/Web
             │
             ▼
      EP-14-008 Organization/Parties
         ┌───┴────────────┐
         ▼                ▼
 EP-14-009 Sales      EP-14-012 Expenses
         │                │
         ▼                │
 EP-14-010 Treasury ◄──────┘
         │                │
         ▼                ▼
 EP-14-011 Commission   EP-14-013 Payments/Transfers/Withdrawals
         └──────────┬─────┘
                    ▼
            EP-14-014 Documents
                    ▼
            EP-14-015 Invoices
                    ▼
         EP-14-016 Reconciliation
                    ▼
           EP-14-017 Imports
                    ▼
      EP-14-018 Account Reconciliation
                    ▼
          EP-14-019 Corrections
                    │
       ┌────────────┼───────────────┐
       ▼            ▼               ▼
 EP-14-020      EP-14-021      EP-14-022
 Recurring         Tax          Commissions
       └────────────┼───────────────┘
                    ▼
          EP-14-023 Planning
                    ▼
          EP-14-024 Dashboard/Review
                    ▼
          EP-14-025 AI Platform
                    ▼
          EP-14-026 AI Capabilities
                    ▼
          EP-14-027 WhatsApp
                    ▼
                  M9 gate
```

`EP-14-028` y `EP-14-029` avanzan transversalmente.

## Critical path de producto

```text
governance
→ repo
→ persistence
→ tenancy/auth
→ transaction/idempotency/audit
→ organization/parties
→ sale/expense
→ treasury
→ allocations
→ documents/invoices
→ bank-first
→ corrections
→ obligations/planning
→ dashboard/review
→ AI proposals
→ WhatsApp
→ release gate
```

Sales y Expenses pueden avanzar en paralelo después de las foundations compartidas.

---

# 7. Definition of Ready y unidad de implementación

## D-PLAN-034 — El Issue es la unidad mínima planificada de implementación

Una Epic no se entrega a un agente como instrucción genérica. Debe descomponerse en issues con resultado concreto, scope cerrado, dependencias, baseline, aceptación, tests y final inequívoco.

## D-PLAN-035 — Un Issue puede atravesar varias capas

No se crearán tickets artificiales por controller/service/repository si la capacidad solo tiene sentido conjuntamente. Un issue puede atravesar Domain/Application/Persistence/API/Web/Tests según el slice.

## D-PLAN-036 — `Ready` es un gate real

Estados conceptuales:

```text
DRAFT → READY → IN PROGRESS → IN REVIEW → DONE
```

Laterales:

```text
BLOCKED
PRODUCT DECISION REQUIRED
ARCHITECTURE DECISION REQUIRED
DESIGN REQUIRED
```

`READY` significa que el implementador no necesita inventar producto o arquitectura.

## Definition of Ready — Issue

Todo issue Ready debe cumplir:

1. **Identidad:** título específico, Epic, Milestone, tipo, prioridad, áreas y dependencias.
2. **Objetivo:** capacidad/garantía observable que existirá al cerrar.
3. **In scope / Out of scope.**
4. **Baseline references:** IDs concretos `D-*`, `R-*`, `ST-*`, `FLW-*`, `INV-*`, `SCR-*`, `D-UI-*`, `D-WA-*`, `D-AI-*`, `D-ARCH-*`, etc.
5. **Acceptance criteria observables**, incluyendo happy path.
6. **Casos negativos/conflictivos.**
7. **Ownership/boundaries:** owner module, contratos públicos, schemas/tablas afectados.
8. **Persistencia:** source/projection, migration, constraints, índices, RLS, locking.
9. **Seguridad:** actores, capabilities, scopes, step-up y Evidence access cuando aplique.
10. **Impacto financiero:** Sale/Expense, CxC, CxP, Cash, Commission, Tax, Forecast y Audit indicando cambia/no cambia/no aplica.
11. **Idempotencia/concurrencia.**
12. **Audit/Evidence:** evento esperado, actor, canal, correlation, causality, before/after.
13. **API:** Query/Command, Preview, Confirm, request/response/errors/OpenAPI.
14. **Web:** `SCR-*`, `D-UI-*`, `UI-ACT-*`, estados, CTA, loading/error/processing/responsive.
15. **Testing requerido** por capas.
16. **Dependencias resueltas.**
17. **Sin decisiones materiales abiertas.**

## D-PLAN-037 — Un agente debe detener el scope afectado ante ambigüedad material

Usar `needs:product-decision` cuando la decisión afecte regla financiera, estado, authority, permission, cash effect, relación económica/documental, confirmación, ajuste/reverso, AI authority o duplicado.

## D-PLAN-038 — ADR vs cambio de baseline

- cambio técnico compatible/local: puede resolverse en PR;
- decisión técnica duradera no fijada: puede requerir ADR;
- cambio de regla financiera, autoridad, transacciones, autonomía IA, multimoneda, estilo arquitectónico estructural: requiere revisar baseline.

---

# 8. Definition of Done

## D-PLAN-039 — `Code complete` no equivale a `Done`

Un issue está Done solo cuando comportamiento y evidencia cumplen su contrato.

## Definition of Done — Issue

1. acceptance criteria satisfechos;
2. IDs de baseline respetados;
3. tests requeridos presentes y verdes;
4. property tests cuando modifica invariantes críticas;
5. migration fresh/upgrade, constraints, índices y RLS cuando aplique;
6. cross-tenant tests para recursos tenant-owned;
7. Audit correcto y rollback sin falso Audit;
8. retry/idempotency/concurrency cubiertos;
9. OpenAPI/client/contracts actualizados;
10. frontend sin optimistic financial commit y con Preview/refetch;
11. E2E critical path actualizado;
12. `quality/requirements-map.yml` actualizado;
13. observabilidad relevante añadida;
14. documentación duradera actualizada cuando corresponda;
15. sin TODO financiero, bypass RLS, skip Audit/idempotency o implementación falsa;
16. PR aprobado con required checks verdes.

## D-PLAN-040 — Una Epic no termina por cerrar todos sus issues

También requiere vertical slices integrados, cobertura crítica de baseline, staging validado y ausencia de gaps bloqueantes.

## D-PLAN-041 — Un bug material requiere regression test permanente

Bug financiero, de tenant isolation o seguridad material: reproducción → fix → regression test cuando sea automatizable.

## D-PLAN-042 — Ciertos cambios requieren aceptación humana aunque CI esté verde

Label `needs:financial-qa` para cálculos, semántica financiera, Reconciliation/Allocation, corrections/reversals, impacto monetario o UX financiera material.

---

# 9. GitHub Project, fields y labels

## D-PLAN-043 — Estado, prioridad y milestone se modelan como fields; labels describen naturaleza/riesgo

**Project fields:**

```text
Status
Milestone
Epic
Priority
Risk
Owner
Estimate   // cuando se decida estimar
```

**Status:** Draft, Ready, In Progress, In Review, Blocked, Done.

**Priority:** P0, P1, P2, P3.

**Risk:** Critical, High, Normal, Low.

## D-PLAN-044 — Labels con prefijos estables

### `type:*`

```text
type:epic
type:feature
type:bug
type:infra
type:test
type:refactor
type:docs
type:design
type:adr
```

### `area:*`

```text
area:organization
area:access
area:parties
area:sales
area:expenses
area:treasury
area:documents
area:reconciliation
area:commissions
area:tax
area:planning
area:review
area:ai
area:imports
area:audit
area:whatsapp
area:web
area:platform
area:infra
```

### `risk:*`

```text
risk:financial-integrity
risk:tenant-isolation
risk:migration
risk:concurrency
risk:external-provider
risk:ai-critical
risk:data-loss
```

### `needs:*`

```text
needs:product-decision
needs:architecture-decision
needs:design
needs:financial-qa
needs:security-review
needs:provider-smoke
needs:manual-validation
```

### `gate:*`

```text
gate:rls
gate:concurrency
gate:ai-eval
gate:performance
gate:dr
gate:multi-browser
```

No se crea un label por cada baseline ID.

---

# 10. Plantillas canónicas

## D-PLAN-045 — Plantilla de Epic

```markdown
# Objective

# Milestone

# Problem

# Scope
## In scope
## Out of scope

# Baseline coverage
- D-...
- R-...
- ST-...
- FLW-...
- INV-...
- D-ARCH-...

# Dependencies
## Requires
## Enables

# Vertical slices

# Deliverables

# Epic acceptance criteria

# Required quality gates

# Risks

# Child issues

# Definition of Done
- [ ] Child issues Done
- [ ] Vertical slices E2E
- [ ] Requirements coverage complete
- [ ] Staging validated
- [ ] No critical baseline gaps
```

## D-PLAN-046 — Plantilla de Issue implementable

```markdown
# Objective

# Parent
Epic:
Milestone:

# Context

# Scope
## In scope
## Out of scope

# Baseline references
## Functional
## UX / Channels
## Architecture / NFR

# Ownership / boundaries
Owner module:
Consumed contracts:
Schemas/tables affected:

# Required behavior

# Financial impact
| Position | Impact |
|---|---|
| Sale/Expense | |
| CxC | |
| CxP | |
| Cash | |
| Commission | |
| Tax | |
| Forecast | |

# Authorization / tenancy

# Data / migrations

# Idempotency / concurrency

# Audit / Evidence

# API contract

# UX

# Acceptance criteria
## Happy path
## Negative / conflict cases
## Retry / concurrency

# Required tests
- [ ] Domain
- [ ] Property
- [ ] Application
- [ ] PostgreSQL integration
- [ ] RLS
- [ ] Idempotency
- [ ] Concurrency
- [ ] Audit
- [ ] Contract
- [ ] Component
- [ ] E2E
- [ ] Other

# Observability

# Requirements coverage

# Dependencies
Blocked by:
Blocks:

# Agent constraints
- Do not modify financial semantics.
- Do not broaden scope.
- Do not bypass module boundaries.
- Escalate product ambiguity.

# Definition of Done
```

## D-PLAN-047 — Plantilla de Pull Request

```markdown
# Implements
Closes #
Epic:
Milestone:

# Summary

# Baseline implemented

# Implementation notes

# Financial behavior

# Architecture boundaries

# Database
- [ ] No DB change
- [ ] Migration added
- [ ] Fresh migration tested
- [ ] Upgrade tested
- [ ] RLS verified
- [ ] Tenant-safe FK/constraints verified

# Tests
- [ ] Domain
- [ ] Property
- [ ] Application
- [ ] PostgreSQL
- [ ] RLS
- [ ] Idempotency
- [ ] Concurrency
- [ ] Audit
- [ ] Contract
- [ ] Component
- [ ] E2E

# Requirements map
- [ ] Updated
- [ ] Not required — reason:

# Security

# Observability

# UX evidence

# Manual validation

# Risk

# Product decisions
- [ ] No new product decision introduced
- [ ] Decision already covered by baseline
- [ ] ADR:
- [ ] Baseline revision required — PR must not merge yet

# Checklist
- [ ] Scope matches issue
- [ ] No unrelated refactor
- [ ] Required gates green
- [ ] No critical TODO
```

## D-PLAN-048 — Por defecto un Issue implementable produce un PR principal

Se permiten stacked PRs cuando migration/refactor/IaC preparatorio sea realmente inseparable, manteniendo todos los PR ligados al mismo issue y secuencia explícita.

---

# 11. Contrato operativo para Cursor/agentes

## D-PLAN-049 — Fuente de autoridad

Antes de modificar código, el agente debe leer: issue, Epic padre, baseline IDs citados, contratos/ADRs relacionados y código actual del módulo.

## D-PLAN-050 — Scope estricto

No rediseñar módulos, agregar features futuras, cambiar permisos, simplificar excepciones o modificar stack fuera del issue.

## D-PLAN-051 — Las decisiones financieras no se optimizan por conveniencia

Ejemplos prohibidos:

- persistir CxC editable porque sea más fácil;
- crear CashMovement desde Sales;
- auto-confirmar AIProposal por confidence alta;
- fusionar documento y hecho económico para reducir tablas.

## D-PLAN-052 — No interpretar ausencia de criterio como permiso

Si issue y baseline no resuelven un caso material: no inventar; escalar.

## D-PLAN-053 — Decisiones técnicas locales permitidas

El agente puede elegir nombres internos, helpers, APIs equivalentes de librerías aprobadas, estructura de tests, refactor local necesario o índice técnico evidente, siempre que no cambie dominio, API pública, authority, persistencia semántica, seguridad o garantía transaccional.

## D-PLAN-054 — Nuevas dependencias requieren justificación

No introducir tooling duplicado o cambio de proveedor/major sin verificar compatibilidad y proceso ADR/baseline correspondiente.

## D-PLAN-055 — Las migrations se consideran código crítico

Inspeccionar SQL, preservar datos, evitar cambios destructivos implícitos, mantener RLS y probar fresh + upgrade.

## D-PLAN-056 — No modificar tests para ocultar una regresión

Una expectation financiera existente solo cambia si una decisión de baseline autoriza el nuevo resultado.

## D-PLAN-057 — Un fallo de arquitectura no se corrige perforando boundaries

Usar contratos públicos/Application orchestration o revisar formalmente el boundary. Nunca importar internals/repositorios privados de otro módulo.

## D-PLAN-058 — Los errores no deben provocar “fallback financiero”

Si no se pueden garantizar authorization, tenancy, transaction, Audit o idempotency: fail-closed.

## D-PLAN-059 — El agente completa tests dentro del mismo issue

No posponer la evidencia mínima de aceptación a otro ticket.

## D-PLAN-060 — El agente actualiza trazabilidad

Actualizar `quality/requirements-map.yml` cuando el PR implemente/amplíe cobertura de IDs normativos.

## D-PLAN-061 — El agente informa desviaciones

PR declara divergencias, limitaciones, riesgos, decisiones técnicas y trabajo pendiente; no existen cambios silenciosos de scope.

## D-PLAN-062 — Un PR no mergea solo porque compile

Required checks se seleccionan por paths/riesgo e incluyen, cuando aplique, strict TS, architecture rules, domain/property, PostgreSQL, concurrency/idempotency, RLS, contracts, frontend, E2E, migrations y security.

## D-PLAN-063 — High-risk changes requieren revisión adicional

Cambios `risk:financial-integrity`, `risk:tenant-isolation`, `risk:migration`, `risk:data-loss` o `risk:ai-critical` no dependen únicamente de la revisión automática del agente que los implementó.

## D-PLAN-064 — Refinamiento progresivo del backlog

Se conoce todo el roadmap macro, pero el backlog ejecutable detallado se mantiene aproximadamente un milestone por delante del trabajo activo.

```text
Milestone N → issues Ready → ejecución
Milestone N+1 → refinamiento en paralelo
```

Esto evita cientos de tickets prematuramente obsoletos sin dejar decisiones estructurales abiertas.

---

# 12. Requirements Coverage Map y trazabilidad

## D-PLAN-065 — Todo ID normativo debe tener owner de implementación

Cada ID de CPY-BASE-01…13 debe mapearse a Milestone, Epic y forma de verificación; cuando exista implementación concreta, también a Issue y test/review.

## D-PLAN-066 — No todos los IDs requieren el mismo tipo de test

- reglas financieras → Domain/property/concurrency/integration;
- estados → Domain + UI cuando correspondan;
- flows → integration/E2E/golden;
- UX → component/Playwright/QA;
- architecture → dependency tests/RLS/IaC/review;
- NFR → performance/security/restore/operational gates.

## D-PLAN-067 — Tres niveles de criticidad

### `CRITICAL`

Violación puede duplicar dinero, alterar posiciones, perder historia, cruzar tenants o conceder autoridad financiera a IA. Evidencia automática siempre que sea viable.

### `MATERIAL`

Afecta operación, explicación, estado, permisos, forecast, documentos o UX financiera. Requiere test o revisión explícita.

### `SUPPORTING`

Convención/garantía auxiliar; puede cubrirse por lint, architecture test, manual review o documentación.

## D-PLAN-068 — Formato conceptual de `quality/requirements-map.yml`

```yaml
requirements:
  - id: R-COL-005
    source: CPY-BASE-03
    criticality: CRITICAL
    milestone: M1
    epics: [EP-14-010]
    vertical_slices: [VS-02]
    implementation:
      modules: [treasury, reconciliation]
    verification:
      - type: domain-test
        ref: collection-allocation-limits
      - type: property-test
        ref: collection-allocation-properties
      - type: concurrency-test
        ref: concurrent-collection-allocations
    status: covered
```

Estados conceptuales:

```text
UNMAPPED
PLANNED
IMPLEMENTED_UNVERIFIED
COVERED
BLOCKED
NOT_APPLICABLE
```

`NOT_APPLICABLE` requiere justificación revisada.

---

# 13. Cobertura por familias

La implementación mantendrá el requirements-map individual por ID, pero la gobernanza se organiza por familias para evitar una tabla manual inmantenible.

## Foundation / Organization / Access / Tenancy

**Roadmap:** M0, EP-14-003…008.  
**Verificación:** architecture tests, PostgreSQL, tenant-safe FKs, RLS adversarial, auth/session/migrations.

**Invariantes:**

- `INV-TRACE-001` — toda fila tenant-owned queda bajo aislamiento Workspace.
- `INV-TRACE-002` — conocer UUID externo nunca concede acceso.
- `INV-TRACE-003` — autorización y validación financiera son decisiones separadas.

## Money y precisión

**Baseline dominante:** `R-MON-*`, `R-TAXBASE-*`.  
**Roadmap:** M0+ transversal.  
**Verificación:** Money unit/property, serialization, PostgreSQL, rounding.

## Sales / Receivables

**Roadmap:** M1, EP-14-008/009, `VS-01`.  
**Verificación:** Domain/property/Application/DB/E2E.

- `INV-TRACE-004` — Sale confirmada: vendido/CxC ↑; Caja sin cambio.
- `INV-TRACE-005` — Invoice posterior no vuelve a crear CxC.

## Collections / Cash-In

**Roadmap:** M1, EP-14-010, `VS-02/07`.  
**Verificación:** transaction/property/idempotency/concurrency/golden.

- `INV-TRACE-006` — Collection sin Allocation: Caja sí; CxC/Commission no.
- `INV-TRACE-007` — CashMovement existente + Collection posterior = un único efecto monetario.

## Commission generation

**Roadmap:** M1 EP-14-011; settlement M6 EP-14-022.  
**Verificación:** properties acumulativas/rounding/chargeback.

- `INV-TRACE-008` — Sale no cobrada → Commission 0.
- `INV-TRACE-009` — 100 % cobrado → Commission final exacta sobre neto × snapshot rate.

## Expenses / Payables

**Roadmap:** M2 EP-14-012, `VS-03`.  
**Verificación:** Domain/property/integration/E2E.

- `INV-TRACE-010` — Expense: gasto/CxP ↑; Caja sin cambio.

## Payments / Cash-Out

**Roadmap:** M2 EP-14-013, `VS-04`.  
**Verificación:** transaction/property/concurrency/idempotency.

- `INV-TRACE-011` — Payment sin Allocation: Caja ↓; CxP específica sin cambio.
- `INV-TRACE-012` — Allocation ordinaria no crea saldo negativo.

## Transfers / Partner Withdrawals

**Roadmap:** M2 EP-14-013, `VS-05`.  
**Verificación:** atomicity/property/Audit.

- `INV-TRACE-013` — Transfer: cuentas cambian, Caja consolidada no.
- `INV-TRACE-014` — PartnerWithdrawal reduce Caja sin aumentar gasto operativo.

## Documents / Invoices

**Roadmap:** M3 EP-14-014/015, `VS-06`.  
**Verificación:** integrity/access/upload/Invoice/domain/E2E.

- `INV-TRACE-015` — Invoice registrada no mueve Caja.
- `INV-TRACE-016` — Invoice vinculada no crea otra Sale/CxC ni Expense/CxP.

## Reconciliation / Allocations

**Roadmap:** primitives M1/M2; M3 EP-14-016; M4 EP-14-018.  
**Verificación:** allocation properties, compatibility, human confirmation, replacement history, account reconciliation.

- `INV-TRACE-017` — conciliar/clasificar movimiento existente no crea otro efecto de Caja.
- `INV-TRACE-018` — saldo final coincidente no basta si existen movimientos no resueltos que se compensan.

## Imports / bank-first

**Roadmap:** M4 EP-14-017/018, `VS-07/08`.  
**Verificación:** batch identity, parser, dedupe, retries, golden bank-first.

- `INV-TRACE-019` — misma identidad técnica reimportada no duplica CashMovement.
- `INV-TRACE-020` — importe/fecha similares no bastan para eliminar dos movimientos reales.

## Corrections / Refunds / Reversals

**Roadmap:** M5 EP-14-019, `VS-09`.  
**Verificación:** golden writeoff/refund/chargeback/reversal/duplicate/allocation replacement/CashAdjustment.

- `INV-TRACE-021` — un hecho que participó de la verdad histórica no desaparece.
- `INV-TRACE-022` — EconomicAdjustment no mueve Caja.
- `INV-TRACE-023` — Refund es dinero real nuevo y no invalida automáticamente el original.
- `INV-TRACE-024` — MonetaryReversal conserva original + compensatorio y reabre posiciones.
- `INV-TRACE-025` — duplicate representation no genera dinero compensatorio ficticio.

## Recurring Expenses

**Roadmap:** M6 EP-14-020/023, `VS-10`.

- `INV-TRACE-026` — RecurringOccurrence prevista ≠ Expense confirmado.
- `INV-TRACE-027` — materialización sustituye occurrence en Forecast; no se cuentan ambos.

## Tax

**Roadmap:** M6 EP-14-021, `VS-11`.

- `INV-TRACE-028` — TaxEstimate ≠ TaxObligation.
- `INV-TRACE-029` — obligación confirmada sustituye reserva estimada equivalente.

## Cash availability

**Roadmap:** Treasury M1/M2; Planning M6 EP-14-023.

- `INV-TRACE-030` — Caja se explica exclusivamente por movimientos monetarios confirmados.
- `INV-TRACE-031` — saldo observado nunca sobrescribe silenciosamente saldo calculado.
- `INV-TRACE-032` — Caja libre estimada no incorpora CxC futura como dinero actual.

## Forecast

**Roadmap:** M6 EP-14-023, `VS-10/11/12`.

- `INV-TRACE-033` — una misma porción monetaria no puede estar simultáneamente realizada y prevista.

Todos `INV-FC-001…008` de CPY-BASE-07 son `CRITICAL`.

## Dashboard / Review / Search

**Roadmap:** M6 EP-14-024, `VS-12`.

- `INV-TRACE-034` — KPI financiero material tiene drill-down a hechos concretos.
- `INV-TRACE-035` — Review item se resuelve al desaparecer la causa, no por flag independiente.
- `INV-TRACE-036` — Search no permite inferir objetos fuera del scope autorizado.

## Audit / Evidence

**Roadmap:** M0 EP-14-006 + transversal.

- `INV-TRACE-037` — Command material exitoso tiene trazabilidad suficiente.
- `INV-TRACE-038` — rollback no deja Audit que afirme éxito inexistente.
- `INV-TRACE-039` — relación reemplazada conserva la anterior.
- `INV-TRACE-040` — puede reconstruirse exactamente AIProposal/version confirmada.

## IA

**Roadmap:** M7 EP-14-025/026, `VS-13`.

- `INV-TRACE-041` — LLM nunca crea/muta por autoridad propia un hecho financiero.
- `INV-TRACE-042` — confidence alta no elimina confirmación material exigida.
- `INV-TRACE-043` — output fuera de schema nunca se interpreta como Command.
- `INV-TRACE-044` — Proposal stale no puede ejecutarse usando realidad antigua.
- `INV-TRACE-045` — cifras de respuestas financieras provienen de Queries/projections oficiales.

## WhatsApp

**Roadmap:** M8 EP-14-027, `VS-14/15`.

- `INV-TRACE-046` — WhatsApp y Web terminan en los mismos Commands.
- `INV-TRACE-047` — sender desconocido no puede leer ni modificar finanzas.
- `INV-TRACE-048` — confirmación de Proposal no evita revalidación final.
- `INV-TRACE-049` — si CashMovement ya existe, imputar desde WA deja `Caja: sin cambio`.

## UI / Claude Design

**Roadmap:** incremental M0–M8; acceptance M9 EP-14-028.

- `INV-TRACE-050` — UI no presenta Command como confirmado antes del commit.
- `INV-TRACE-051` — Confirmed/Estimated/Proposed distinguibles sin depender solo del color.
- `INV-TRACE-052` — negativos financieros no se ocultan/truncan.
- `INV-TRACE-053` — operación monetaria muestra impacto de Caja antes de confirmar.

## Architecture / Security / DR

**Roadmap:** transversal, EP-14-002…007 y EP-14-029.

- `INV-TRACE-054` — si no se garantizan autorización/tenancy/transacción/idempotencia/Audit: fail-closed.
- `INV-TRACE-055` — restore solo es exitoso después de integrity checks, RLS smoke y golden scenarios.

## D-PLAN-069 — Golden scenarios son requirements anchors

Cada golden scenario cubrirá múltiples reglas y aparecerá en requirements-map como evidencia compartida.

## D-PLAN-070 — `INV-TRACE-*` forma parte de CPY-BASE-14

Son invariantes de implementación/trazabilidad que agrupan reglas ya cerradas; no crean nuevas reglas financieras.

## D-PLAN-071 — Una Epic no puede cerrarse con critical requirements sin cobertura

`critical requirement status != COVERED` bloquea el cierre de Epic/Milestone salvo blocker explícito que también impida cerrar el milestone.

## D-PLAN-072 — Gate de cobertura para MVP

Antes de declarar MVP terminado:

```text
UNMAPPED = 0
CRITICAL != COVERED = 0
MATERIAL != COVERED = 0
```

para todas las capacidades MVP.

## D-PLAN-073 — Cobertura UI

Requirements-map mantiene mapping para cada `SCR-*` y cada `D-UI-*` / `UI-ACT-*` material. Una misma evidencia puede cubrir varios IDs relacionados.

## D-PLAN-074 — Cobertura arquitectónica agrupada por mecanismos

No se necesitan 417 tests aislados para `D-ARCH-*`; pueden compartirse suites de tenant/RLS, command runtime, AI isolation, recovery, contracts, etc., manteniendo el mapping individual de IDs.

## D-PLAN-075 — Cobertura bidireccional

Se debe poder detectar requirement normativo huérfano y tests financieros/golden relevantes sin requisito asociado.

---

# 14. Matrices macro de cobertura

## Baseline → Roadmap

| Baseline | Cobertura principal | Milestones |
|---|---|---|
| CPY-BASE-01 | alcance, actores, capacidades MVP | M0–M9 |
| CPY-BASE-02 | dominio y separación conceptual | M1–M6 |
| CPY-BASE-03 | reglas financieras | M1–M6 |
| CPY-BASE-04 | estados derivados | M1–M6 |
| CPY-BASE-05 | flujos E2E | M1–M8 |
| CPY-BASE-06 | excepciones/correcciones | M5 |
| CPY-BASE-07 | Caja, Reconciliation, Forecast | M1, M4, M6 |
| CPY-BASE-08 | navegación | M0–M9 / EP-14-028 |
| CPY-BASE-09 | pantallas/interacciones | M1–M9 / EP-14-028 |
| CPY-BASE-10 | WhatsApp | M8 |
| CPY-BASE-11 | IA | M7 |
| CPY-BASE-12 | Audit/Documents/Evidence | M0, M3, transversal |
| CPY-BASE-13 | arquitectura/NFR | M0–M9 |

## Vertical Slice → Epic → Baseline dominante

| Slice | Epics | Baseline dominante | Gate esencial |
|---|---|---|---|
| VS-01 | EP-14-008/009 | BASE-02/03/04/05/09 | Sale no mueve Caja |
| VS-02 | EP-14-010/011 | BASE-03/04/05/07 | Caja/CxC/Commission |
| VS-03 | EP-14-012 | BASE-03/04/05 | Expense no mueve Caja |
| VS-04 | EP-14-013 | BASE-03/04/05 | Caja/CxP |
| VS-05 | EP-14-013 | BASE-02/03/05/07 | consolidado = 0 |
| VS-06 | EP-14-014/015/016 | BASE-02/03/05/07/12 | no double-count |
| VS-07 | EP-14-017/018 | BASE-03/05/07 | un CashMovement |
| VS-08 | EP-14-018 | BASE-07 | observed ≠ calculated |
| VS-09 | EP-14-019 | BASE-06/12 | corregir ≠ borrar |
| VS-10 | EP-14-020/023 | BASE-02/04/07 | materialized replaces forecast |
| VS-11 | EP-14-021/022/023 | BASE-03/07 | no estimate double-count |
| VS-12 | EP-14-023/024 | BASE-07/08/09 | KPI traceable |
| VS-13 | EP-14-025/026 | BASE-11/12/13 | AI has no authority |
| VS-14 | EP-14-027 | BASE-10/11 | same Sale Command |
| VS-15 | EP-14-027 | BASE-07/10/11 | Caja sin cambio |

---

# 15. Golden scenarios

Suite mínima heredada de BASE-13:

```text
GOLD-SALE
GOLD-INVOICE
GOLD-COLLECTION-PARTIAL
GOLD-BANK-FIRST
GOLD-EXPENSE
GOLD-PAYMENT
GOLD-TRANSFER
GOLD-RECURRING
GOLD-WRITEOFF
GOLD-CHARGEBACK
GOLD-REFUND
GOLD-PARTNER-WITHDRAWAL
GOLD-TAX-PAYMENT
GOLD-OBSERVED-BALANCE
GOLD-STALE-PREVIEW
```

CPY-BASE-14 añade anchors de integración:

```text
GOLD-COLLECTION-UNALLOCATED
GOLD-PAYMENT-UNALLOCATED
GOLD-INVOICE-NO-ECONOMIC-FACT
GOLD-ALLOCATION-REPLACEMENT
GOLD-COMMISSION-PARTIALS
GOLD-AI-PROPOSAL
GOLD-WHATSAPP-SALE
GOLD-WHATSAPP-BANK-FIRST
```

Estos escenarios no sustituyen unit/property tests; actúan como pruebas integradoras de reglas múltiples.

---

# 16. Normalización y refinamientos de cierre

## D-PLAN-076 — El rango de decisiones queda normalizado

Los IDs `D-PLAN-001…085` son estables. No se renumerarán por reorganización editorial futura.

## D-PLAN-077 — `Evidence foundation` y `Evidence lifecycle` permanecen separadas

EP-14-006 crea primitives de procedencia/auditabilidad necesarias para Commands; EP-14-014 implementa almacenamiento, Document, blob, upload, malware, lifecycle e integridad. No son duplicación.

## D-PLAN-078 — EP-14-016 consolida Reconciliation; no la inaugura

`CollectionSaleAllocation` y `PaymentExpenseAllocation` existen desde M1/M2 bajo ownership Reconciliation. M3 completa contratos, Invoice allocations, lifecycle, replacement, history y UX.

## D-PLAN-079 — Review es incremental pero EP-14-024 posee la experiencia transversal

M3 Review documental, M4 monetaria, M5 excepciones, M6 consolidación principal.

## D-PLAN-080 — Claude Design no es una dependencia temporal situada después de M8

Diseño corre en paralelo desde BASE-08/09 y se activa operativamente cuando los primeros vertical slices están suficientemente definidos para entrar a frontend. El Design System y las primeras superficies representativas se cierran antes de escalar la implementación visual; después, cada conjunto de pantallas se diseña y especifica antes de que Cursor/agentes lo implementen. EP-14-028 permanece transversal y M9 conserva únicamente el acceptance gate final de coherencia, accesibilidad y cobertura visual.

## D-PLAN-081 — La deuda de consolidación conceptual no bloquea implementación

Conceptos introducidos después de BASE-02 —EconomicAdjustment, Refund, MonetaryReversal, CashAdjustment, saldos a favor, observed balance, expected cash date, certainty classes, etc.— deberán integrarse formalmente en la futura baseline consolidada v1.0, pero su semántica/ownership ya está suficientemente cerrada por BASE-06/07/13 para ejecutar el roadmap.

## D-PLAN-082 — Índice canónico de CPY-BASE-14

Este documento organiza:

1. propósito/estado;
2. principios;
3. jerarquía y vertical slices;
4. milestones/epics;
5. dependency graph;
6. DoR/DoD;
7. GitHub/templates;
8. agent contract;
9. requirements coverage;
10. matrices/golden scenarios;
11. normalización, riesgos y cierre.

## D-PLAN-083 — Qué contenido pertenece al documento principal

Incluye decisiones de planificación, 10 milestones, 29 Epics, VS, dependencias, DoR/DoD, templates, agent rules, traceability model, invariantes, gates y matrices macro.

## D-PLAN-084 — Qué no se cierra todavía

No forman parte de CPY-BASE-14 v0.1:

- cientos de issues detallados;
- story points definitivos;
- fechas/sprints;
- asignación de desarrolladores;
- velocity;
- AI thresholds sin calibrar;
- AWS sizing/región concreta;
- costes definitivos.

Son parámetros o decisiones posteriores dentro de los constraints de BASE-13.

---

# 17. Riesgos de implementación

Los principales riesgos a vigilar durante la ejecución son:

1. **doble contabilización** al introducir Documents, imports o bank-first;
2. **perforación de boundaries** para acelerar vertical slices;
3. **projections convertidas accidentalmente en autoridad**;
4. **UI/WhatsApp introduciendo lógica financiera propia**;
5. **AI confidence confundida con autoridad**;
6. **idempotencia incompleta** en webhook, imports, Commands o workers;
7. **cross-tenant leakage** por queries o relaciones incorrectas;
8. **correcciones implementadas como delete/edit destructivo**;
9. **tests demasiado E2E** sin protección de Domain/property/concurrency;
10. **backlog excesivamente prematuro** y desalineado de la implementación real;
11. **diseño visual que oculte certeza, negativos o impacto financiero**;
12. **release funcional sin restore/security/performance demostrados**.

La política del roadmap es detectar estos riesgos mediante gates estructurales, no mediante confianza en revisión manual tardía.

---

# 18. Estrategia posterior a CPY-BASE-14

Después de añadir este documento a las fuentes canónicas:

## Fase A — GitHub Bootstrap

Crear:

- Milestones M0–M9;
- Project fields;
- labels;
- Epics reales;
- issue templates;
- PR template;
- CODEOWNERS;
- `quality/requirements-map.yml` inicial;
- estructura ADR;
- reglas para agentes.

## Fase B — M0 Backlog

Descomponer `EP-14-001…007` en issues que cumplan Definition of Ready.

## Fase C — Implementación M0

Comenzar código únicamente con issues Ready.

En paralelo se refina M1, manteniendo aproximadamente un milestone ejecutable por delante.

---

# 19. Estado final

## D-PLAN-085 — CPY-BASE-14 queda funcionalmente cerrado

**Estado:** Cerrado para baseline inicial.

CPY-BASE-14 define:

- estrategia de implementación;
- 10 milestones;
- 29 Epics;
- 15 vertical slices;
- dependencias y critical path;
- quality gates acumulativos;
- Definition of Ready/Done;
- GitHub conventions y templates;
- contrato para Cursor/agentes;
- estrategia Claude Design;
- orden IA/WhatsApp;
- requirements coverage y `quality/requirements-map.yml`;
- 55 invariantes `INV-TRACE-*`;
- golden scenarios;
- criterio de milestone y MVP terminado.

No quedan decisiones estructurales de planificación que deban resolverse antes de iniciar el GitHub Bootstrap y descomponer M0 en issues reales.

---

# 20. Resumen ejecutivo

La secuencia de entrega queda:

```text
M0 Engineering Foundation
→ M1 Commercial & Cash-In
→ M2 Expense & Cash-Out
→ M3 Documents/Invoices/Reconciliation
→ M4 Imports/Bank-First/Account Reconciliation
→ M5 Corrections & Edge Cases
→ M6 Obligations/Planning/Management View
→ M7 AI-Assisted Operations
→ M8 WhatsApp
→ M9 Production Readiness
```

Con dos líneas transversales permanentes:

```text
Claude Design: Design System → pilot screens → handoffs incrementales ───► M9 acceptance
Observability/Security/DR ────────────────────────────────────────────────► M9 release gate
```

La regla de ejecución para el desarrollo es:

> **El issue decide qué capacidad implementar porque la baseline ya decidió qué significa. Cursor/agentes pueden decidir cómo implementarla dentro del contrato, pero no pueden inventar su semántica financiera.**
