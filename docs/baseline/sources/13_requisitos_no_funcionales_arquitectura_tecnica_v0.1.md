# CPY-BASE-13 — Requisitos no funcionales y arquitectura técnica
## Versión 0.1 — Cerrado para baseline inicial

**Proyecto:** ControlPyme AI  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-09-02  
**Fuentes normativas funcionales:** CPY-BASE-01 a CPY-BASE-12 v0.1  
**Cobertura:** CPY-BASE-13 completo — bloques 1–12.

---

# 0. Propósito

Este documento consolida y cierra las decisiones de arquitectura técnica y requisitos no funcionales de CPY-BASE-13 para ControlPyme AI.

No sustituye ni redefine CPY-BASE-01 a CPY-BASE-12. La arquitectura aquí descrita existe para implementar la baseline funcional respetando, en particular:

1. integridad financiera;
2. trazabilidad;
3. separación entre hecho económico, documento y movimiento de dinero;
4. una única verdad financiera operacional;
5. IA sin autoridad financiera;
6. idempotencia;
7. estados explícitos y derivados;
8. correcciones mediante historial, ajustes y reversos;
9. aislamiento multi-tenant;
10. simplicidad operativa y ausencia de sobrearquitectura innecesaria.

La regla arquitectónica central permanece:

> **IA propone → dominio valida → reglas deterministas ejecutan → operación queda registrada y auditada.**

Y la regla financiera estructural continúa siendo:

> **evento económico ≠ documento ≠ movimiento de dinero.**

---

# 1. Estado de la definición

CPY-BASE-13 queda cerrado para la baseline inicial.

La definición abarca:

1. objetivos arquitectónicos, NFR, restricciones y estilo general;
2. boundaries del monolito modular y arquitectura del dominio;
3. persistencia, transacciones, concurrencia e idempotencia;
4. auditoría, Document/Evidence y object storage;
5. arquitectura IA, pipelines, schemas y aislamiento de autoridad;
6. WhatsApp, procesamiento asíncrono, jobs e importaciones;
7. API/backend y arquitectura frontend;
8. seguridad, autenticación, autorización y aislamiento multi-tenant;
9. observabilidad, continuidad, backup, recuperación y despliegue;
10. selección del stack tecnológico;
11. estrategia de testing y quality gates;
12. revisión integral, resolución de conflictos y diagramas finales.

El rango final de decisiones arquitectónicas de este documento es `D-ARCH-001` a `D-ARCH-417`.

Los parámetros operacionales expresamente configurables —por ejemplo región AWS concreta, tamaños de instancias, límites de rate, modelos IA por capability y thresholds calibrados— no constituyen decisiones arquitectónicas abiertas: este documento fija sus constraints y proceso de selección.

---

# 2. Restricciones arquitectónicas heredadas

## C-ARCH-001 — Una única verdad financiera operacional

Toda realidad financiera autoritativa debe tener una única representación efectiva. Las proyecciones, cachés, índices y vistas materializadas son reconstruibles y no constituyen una segunda fuente de verdad.

## C-ARCH-002 — Commit material no ambiguo

Una operación material no puede comunicarse como confirmada si sus hechos obligatorios no quedaron persistidos de manera coherente.

## C-ARCH-003 — Integridad por encima de disponibilidad

Cuando el sistema no pueda garantizar autorización, aislamiento tenant, atomicidad, idempotencia o auditoría material, debe fallar cerrado.

## C-ARCH-004 — Los canales son adapters

Web, WhatsApp, imports y futuras integraciones no poseen dominios financieros paralelos. Todos terminan en la misma Application Layer y el mismo dominio.

## C-ARCH-005 — IA fuera del núcleo transaccional financiero

Los modelos pueden interpretar, clasificar, extraer, rankear o explicar, pero nunca escribir directamente Sale, Expense, Collection, Payment, CashMovement, Allocation, SalesCommission, TaxObligation ni ninguna otra verdad financiera.

## C-ARCH-006 — Estado actual e historia deben coexistir

ControlPyme necesita conocer tanto el estado autoritativo vigente como la procedencia, causalidad y evolución material que llevaron a él.

## C-ARCH-007 — Capas documentales separadas

Se mantiene:

`Document original ≠ OCR/Transcript ≠ AIProposal ≠ hecho financiero`.

## C-ARCH-008 — Contexto tenant obligatorio

Todo hecho empresarial pertenece a un workspace. En el MVP existe una Company por workspace, pero la infraestructura se diseña como SaaS multi-workspace con aislamiento estricto.

---

# 3. Prioridades no funcionales

Orden de prioridad arquitectónica:

1. integridad financiera;
2. auditabilidad y reconstrucción;
3. seguridad y aislamiento;
4. consistencia;
5. recuperabilidad;
6. disponibilidad;
7. rendimiento;
8. mantenibilidad;
9. escalabilidad;
10. optimización de coste.

Ante conflicto entre objetivos se debe respetar este orden salvo decisión explícita documentada.

---

# 4. Requisitos no funcionales

## 4.1. Integridad

### NFR-INT-001
Ninguna operación aceptada puede violar invariantes financieras.

### NFR-INT-002
Una misma realidad monetaria efectiva se representa una sola vez.

### NFR-INT-003
Los Commands materiales compuestos son atómicos en la medida necesaria para mantener invariantes.

Ejemplo conceptual de Cobro nuevo e imputado:

- Collection;
- CashMovement nuevo o vínculo a uno existente;
- Allocation(s);
- SalesCommission(s) que nazcan por la parte imputada;
- AuditEvent(s) obligatorios.

El usuario solo recibe éxito después de que la transacción autoritativa commit.

### NFR-INT-004
Las invariantes críticas se protegen en dominio y, cuando sea posible, también mediante constraints/índices/FK/locking en persistencia.

### NFR-INT-005
Las reentregas o retries técnicos no pueden duplicar operaciones financieras.

---

## 4.2. Consistencia

### D-ARCH-001 — Consistencia fuerte para el núcleo financiero

El core financiero autoritativo utiliza consistencia fuerte.

Se permite consistencia eventual para:

- índices de búsqueda;
- notificaciones;
- procesamiento documental;
- IA;
- cachés;
- ciertas projections;
- analytics no críticos.

Una projection eventual nunca puede ser la única autoridad para validar un Command financiero. El commit revalida siempre contra estado autoritativo.

---

## 4.3. Disponibilidad

### NFR-AVL-001
Objetivo de ingeniería del core Web/API: **99,9 % mensual**.

No constituye todavía un SLA contractual.

### NFR-AVL-002
Una indisponibilidad de IA o WhatsApp no debe impedir las operaciones financieras manuales estructuradas por Web.

### NFR-AVL-003
Si no puede garantizarse auth, aislamiento tenant, transacción, idempotencia o auditoría material, el sistema falla cerrado.

No se requiere active-active multi-región en el MVP.

---

## 4.4. Rendimiento

Objetivos p95 iniciales:

| Operación | Objetivo |
|---|---:|
| Query simple/lista | < 500 ms |
| Query común compleja / KPI | < 1 s |
| Dashboard normal | < 2 s |
| Command financiero sin dependencias externas | < 750 ms |
| Búsqueda común | < 1 s |
| Aceptación de upload/webhook | < 2 s |

OCR, STT y LLM son asíncronos y no están incluidos en los objetivos de Command sin dependencias externas.

---

## 4.5. Escalabilidad

### D-ARCH-002 — Escalado vertical primero

Envelope de diseño inicial:

- cientos a pocos miles de workspaces;
- decenas de usuarios por workspace;
- decenas de millones de registros agregados;
- crecimiento sin rediseño estructural.

Estrategia:

- DB relacional con capacidad de crecer verticalmente;
- API stateless escalable horizontalmente;
- workers escalables horizontalmente;
- sin sharding inicial;
- sin microservicios;
- sin event mesh.

---

## 4.6. Seguridad y privacidad

Todo acceso sigue conceptualmente:

`User → Workspace → Role/Scope → Resource → Action`.

Los IDs, URLs o referencias externas nunca son autorización.

Documents/Evidence permanecen privados aunque exista una URL o relación con un objeto financiero.

La IA recibe únicamente contexto mínimo y autorizado.

Los logs/traces no se convierten en un shadow datastore de datos sensibles.

---

## 4.7. Recuperación

Objetivos:

- **RPO PostgreSQL / verdad financiera y metadata autoritativa ≤ 5 minutos**;
- **RPO documental ante pérdida completa de región ≤ 15 minutos**;
- **RTO del servicio ≤ 4 horas**.

Los fallos ordinarios de objetos se protegen además mediante durabilidad nativa, versioning y controles de integridad. La estrategia requiere backups, PITR, replicación/backup de object storage, infraestructura reproducible, runbooks y restore drills.

---

## 4.8. Mantenibilidad

### Reglas

- una regla financiera tiene una implementación lógica autoritativa;
- los módulos tienen APIs internas explícitas;
- controllers/jobs/adapters no escriben arbitrariamente tablas de otro módulo;
- las decisiones arquitectónicas utilizan IDs `D-ARCH-*`;
- el Shared Kernel permanece pequeño.

---

## 4.9. Observabilidad

Todo request/Command material conserva `correlation_id`.

Se distinguen:

- fallo técnico;
- rechazo de dominio;
- rechazo de autorización;
- violación potencial de integridad;
- fallo IA;
- fallo proveedor externo.

Las violaciones potenciales de invariantes reciben prioridad de alerta elevada.

---

# 5. Estilo arquitectónico general

## D-ARCH-003 — Monolito modular para el MVP

Se adopta un **Modular Monolith**.

Características:

- un backend lógico principal;
- módulos internos con ownership explícito;
- una base relacional transaccional compartida;
- frontend desplegable de forma separada;
- procesos API, Worker y Scheduler pueden desplegarse por separado aunque compartan codebase y dominio.

No se adoptan microservicios en el MVP.

### Razones

- muchas operaciones cruzan dominios y requieren atomicidad;
- el volumen previsto no justifica complejidad distribuida;
- el dominio todavía está evolucionando;
- la separación modular permite futura extracción si alguna frontera lo justifica.

---

## D-ARCH-004 — Arquitectura por capas

```text
Interfaces
    ↓
Application
    ↓
Domain
    ↑
Infrastructure implementa ports
```

### Interfaces
Web/API/WhatsApp/import adapters.

### Application
Commands, Queries, autorización, transacciones y orquestación.

### Domain
Invariantes, cálculos, políticas, transiciones y semántica financiera.

### Infrastructure
PostgreSQL, object storage, queue, IdP, Meta, AI providers, OCR, STT y otros adapters.

El Domain no conoce HTTP, proveedor IA, Meta, storage ni queue.

---

## D-ARCH-005 — Shared Kernel mínimo

Puede contener:

- IDs;
- WorkspaceContext;
- Money;
- Currency;
- tiempo;
- ActorRef;
- Channel;
- CorrelationId/CausationId;
- errores/resultados base.

No contiene reglas de negocio como IVA, Comisión, Allocation, Cash o Forecast.

---

## D-ARCH-006 — No Event Sourcing como fuente primaria

La autoridad es:

- estado transaccional actual;
- historial explícito;
- AuditEvent append-oriented;
- relaciones versionadas/superseded;
- ajustes/reversos.

No se requiere reconstruir cada objeto reproduciendo un event log completo.

---

## D-ARCH-007 — Verdad material confirmada sincrónicamente

Son síncronos, entre otros:

- confirmar Sale;
- confirmar Expense;
- Collection;
- Payment;
- Allocation;
- Reconciliation;
- PartnerWithdrawal;
- TaxObligation;
- ajustes/reversos.

---

## D-ARCH-008 — Procesamiento periférico asíncrono

Candidatos asíncronos:

- malware scan;
- OCR;
- STT;
- AI;
- matching de candidatos;
- import parsing;
- anomalías;
- thumbnails;
- notificaciones;
- reprocessing;
- recurrent jobs;
- actualizaciones de ciertas projections.

---

# 6. Boundaries del dominio

## D-ARCH-009 — Módulos por autoridad semántica, no por pantallas

El backend se divide según ownership de hechos y reglas, no según menú de UI ni tablas aisladas.

Mapa inicial:

```text
Organization
Access
Parties

Sales
Expenses
Treasury
Documents & Evidence
Reconciliation
Commissions
Tax

Planning
Review

AI
Imports
Audit
```

---

## 6.1. Organization

### D-ARCH-010 — Workspace como raíz de aislamiento

Ownership:

- Workspace;
- Company;
- moneda base;
- identificación fiscal;
- timezone;
- settings generales;
- categorías/configuración transversal.

Toda fila empresarial pertenece a un único workspace.

---

## 6.2. Access

### D-ARCH-011 — Autorización y validación de dominio separadas

Ownership:

- User;
- Membership;
- Role;
- AccessScope;
- WhatsAppIdentity;
- estado de acceso.

Access responde:

> ¿puede este actor ejecutar/consultar?

Domain responde:

> ¿es financiera y semánticamente válido?

---

## 6.3. Parties

### D-ARCH-012 — Party + roles económicos

Se adopta `Party` como identidad económica técnica mínima con perfiles/roles:

- Customer;
- Supplier;
- Seller;
- Partner.

Esto permite que una misma identidad sea Customer y Supplier sin duplicación de identidad.

User continúa separado de Seller/Partner.

---

## 6.4. Sales

Ownership:

- Sale;
- datos económicos;
- seller asociado;
- snapshot de commission rate/policy;
- fechas;
- ajustes económicos de Venta;
- write-offs/incobrables;
- reducciones comerciales.

No es dueño de:

- Invoice;
- Collection;
- CashMovement;
- SalesCommission generada;
- Receivable persistida.

---

## 6.5. Expenses

Ownership:

- Expense;
- RecurringExpense;
- RecurringOccurrence;
- ExpenseAdjustment;
- cancelaciones/reducciones.

### D-ARCH-013 — RecurringOccurrence persistida

Cada ocurrencia relevante se persiste para conservar:

- importe esperado;
- fecha prevista;
- estado;
- materialización u omisión;
- vínculo con Expense real.

---

## 6.6. Treasury

Ownership:

- FinancialAccount;
- CashMovement;
- Collection;
- Payment;
- AccountTransfer;
- PartnerWithdrawal;
- Refund;
- SupplierRefund;
- MonetaryReversal;
- CashAdjustment;
- AccountBalanceObservation;
- clasificación monetaria.

### D-ARCH-014 — Solo Treasury crea CashMovement

Ningún otro módulo inserta directamente movimientos de Caja.

### D-ARCH-015 — Collection y Payment pertenecen a Treasury

Motivo:

- Collection puede existir sin Sale imputada;
- Payment puede existir sin Expense imputado;
- ambos pueden nacer de un movimiento bancario previo;
- Payment puede liquidar Expense, Commission o TaxObligation.

---

## 6.7. Documents & Evidence

Ownership:

- Document;
- StoredBlob;
- Evidence;
- Invoice;
- OCR/Transcript derivados;
- DocumentUnit;
- supersesión documental;
- metadata/integridad.

### D-ARCH-016 — Invoice pertenece a Documents

Invoice representa documento estructurado y no el hecho económico.

Una Invoice puede existir antes de estar conciliada con Sale/Expense.

---

## 6.8. Reconciliation

Ownership:

- Reconciliation;
- decisiones de relación;
- confidence/proposal refs;
- diferencias;
- decisión humana;
- supersesión;
- Allocations.

### D-ARCH-017 — Allocations tipadas

No se utiliza una `GenericAllocation` polimórfica libre.

Inicialmente:

- InvoiceSaleAllocation;
- InvoiceExpenseAllocation;
- CollectionSaleAllocation;
- PaymentExpenseAllocation;
- PaymentCommissionAllocation;
- PaymentTaxAllocation.

---

## 6.9. Saldos a favor

### D-ARCH-018 — Anticipos/saldos a favor como posiciones derivadas

No se crean balances autoritativos independientes.

Ejemplos:

`Customer credit = Collections identificadas - allocations - refunds ± ajustes`

`Supplier credit = Payments - allocations - supplier refunds ± ajustes`

---

## 6.10. Commissions

Ownership:

- SalesCommission;
- CommissionAdjustment;
- obligación frente al vendedor;
- reglas deterministas de cálculo.

### D-ARCH-019 — Comisión persistida por incremento causal

Cada Comisión generada conserva, como mínimo:

- Seller;
- Sale;
- Collection;
- Allocation;
- recognized net;
- rate snapshot;
- amount;
- rule version.

---

## 6.11. Tax

Ownership:

- TaxObligation;
- TaxAdjustment;
- obligaciones confirmadas;
- estimador fiscal.

### D-ARCH-020 — TaxEstimate es projection

Una estimación no es TaxObligation.

Solo la obligación confirmada es hecho fuente.

---

## 6.12. EconomicAdjustment

### D-ARCH-021 — Patrón transversal tipado

No existe un módulo global con autoridad para ajustar cualquier cosa.

Cada módulo implementa sus ajustes:

- SaleAdjustment;
- ReceivableWriteOff;
- ExpenseAdjustment;
- CommissionAdjustment;
- TaxAdjustment.

---

## 6.13. Refund, MonetaryReversal y CashAdjustment

### D-ARCH-022

Pertenecen a Treasury cuando implican realidad monetaria.

Son tipos distintos y explícitos.

No se ocultan detrás de `movement_type = OTHER`.

---

## 6.14. AI

### D-ARCH-023 — AIProposal sin autoridad de ejecución

Ownership:

- AIProposal;
- ProposalVersion;
- confidence;
- conflicts;
- candidates;
- field provenance;
- ProcessingRun references.

Una Proposal puede transformarse en Command, pero nunca ejecutarse directamente como hecho financiero.

---

## 6.15. Imports

### D-ARCH-024 — Imports no crea Caja directamente

Ownership:

- ImportBatch;
- ImportItem;
- parsing;
- mapping;
- external identity;
- error/result state.

Treasury decide crear/reutilizar CashMovement.

---

## 6.16. Audit

### D-ARCH-025 — Auditoría material dentro del commit

Audit posee `AuditEvent`.

Un AuditEvent obligatorio que declare una operación exitosa se persiste en la misma transacción autoritativa que el hecho.

---

## 6.17. Planning

### D-ARCH-026 — Forecast sin aggregate autoritativo

Forecast, Caja comprometida, Caja libre y demás proyecciones se calculan desde hechos/configuración/planning data.

Pueden materializarse técnicamente, pero son reconstruibles.

---

## 6.18. Review

### D-ARCH-027 — ReviewItem como projection operativa

Resolver Review significa resolver la causa real.

No existe un `markResolved()` que por sí solo altere realidad financiera.

---

## 6.19. Projections

### D-ARCH-028 — Materializaciones permitidas, segunda verdad prohibida

Pueden existir:

- receivable_projection;
- payable_projection;
- account_balance_projection;
- review_projection;
- dashboard_projection;
- forecast_projection;
- search index.

Todas:

1. son reconstruibles;
2. no se modifican por Commands;
3. no son autoridad exclusiva para validar writes;
4. tienen watermark/version;
5. pueden regenerarse.

---

# 7. Aggregates y transacciones

Aggregates principales:

- Workspace/Company;
- Party;
- Sale;
- Expense;
- RecurringExpense;
- RecurringOccurrence;
- Invoice;
- FinancialAccount;
- CashMovement;
- Collection;
- Payment;
- AccountTransfer;
- PartnerWithdrawal;
- Refund;
- MonetaryReversal;
- Reconciliation;
- SalesCommission;
- TaxObligation;
- Document;
- AIProposal;
- ImportBatch.

## D-ARCH-029 — Aggregate boundary no equivale siempre a transaction boundary

Un Application Command puede modificar varios aggregates dentro de una única DB transaction cuando la integridad financiera lo requiere.

## D-ARCH-030 — Orquestación financiera explícita

No se utiliza choreography de eventos para completar obligatoriamente un hecho financiero.

Ejemplo prohibido:

`CollectionCreated → listener CashMovement → listener Allocation → listener Commission`.

El handler del Command coordina explícitamente el commit.

## D-ARCH-031 — Application coordina; Domain decide

Application:

- carga;
- autoriza;
- abre transacción;
- invoca dominio;
- persiste;
- audita;
- commit.

Domain decide reglas.

## D-ARCH-032 — CQRS ligero

Commands modifican autoridad.

Queries leen/agregan/proyectan.

No se requiere read database separada ni event store.

## D-ARCH-033/034 — Dependencias y ownership de persistencia

Un módulo no importa internals/repositorios de otro.

Las tablas son privadas lógicamente al módulo propietario.

Las Queries pueden integrar read models transversales.

## D-ARCH-035 — Snapshots mínimos de configuración material

Se congela el valor concreto usado cuando afecta historia:

- commission rate;
- policy version;
- expected recurring amount;
- AI schema/pipeline;
- rule version;
- etc.

---

# 8. Persistencia

## D-ARCH-036 — PostgreSQL como DB autoritativa

Se adopta PostgreSQL para:

- ACID;
- constraints;
- FK;
- locking;
- índices;
- SQL relacional;
- JSONB cuando corresponda;
- PITR.

No se usan bases separadas por módulo ni distributed transactions en MVP.

## D-ARCH-037 — Schemas lógicos por módulo

Ejemplo:

```text
organization.*
access.*
parties.*

sales.*
expenses.*
treasury.*
documents.*
reconciliation.*
commissions.*
tax.*

ai.*
imports.*
audit.*

system.*
channels.*
projections.*
```

---

## 8.1. Tenancy

### D-ARCH-038
`workspace_id` obligatorio en toda fila tenant-owned.

### D-ARCH-039
Las relaciones tenant-owned deben impedir FK cross-workspace mediante FK compuestas o mecanismo equivalente.

---

## 8.2. IDs

### D-ARCH-040 — UUIDv7

Se adopta UUIDv7 para entidades materiales y correlation/command IDs cuando corresponda.

El ID no es autorización.

---

## 8.3. Money

### D-ARCH-041 — Unidades menores enteras

Conceptualmente:

```text
Money {
  amount_minor: int64
  currency: ISO-4217
}
```

No float/double.

### D-ARCH-042
La currency se persiste junto al importe material aunque el MVP tenga una moneda base por Company.

### D-ARCH-043
IVA/commission rates usan decimal exacto, no floating point.

### D-ARCH-044
Los resultados monetarios históricos se congelan al nacer y pueden validarse, no recalcularse silenciosamente con configuración futura.

---

## 8.4. Tiempo

### D-ARCH-045
`DATE` para semántica financiera diaria.

### D-ARCH-046
`TIMESTAMPTZ` para instantes técnicos.

### D-ARCH-047
Company tiene timezone IANA.

No se confunden `economic_date` y `recorded_at`.

---

## 8.5. Mutabilidad

### D-ARCH-048
No generic soft delete para hechos financieros.

Correcciones mediante:

- reversal;
- supersession;
- adjustment;
- explicit cancellation.

Maestros pueden quedar inactivos sin borrar historia.

---

## 8.6. Concurrencia

### D-ARCH-049 — Optimistic locking

Aggregates mutables usan `row_version`.

### D-ARCH-050 — Pessimistic locking para saldos compartidos

Allocations requieren locking de source/targets.

### D-ARCH-051 — Orden de locks canónico

IDs se bloquean en orden determinista para reducir deadlocks.

### D-ARCH-052 — READ COMMITTED + locks explícitos

No se adopta SERIALIZABLE globalmente.

---

## 8.7. Allocations físicas

### D-ARCH-053
Tablas específicas por familia de Allocation.

### D-ARCH-054
Correcciones mediante supersesión; no UPDATE silencioso del importe histórico.

Puede utilizarse índice único parcial para relación vigente cuando corresponda.

---

## 8.8. CashMovement

### D-ARCH-055 — Clasificación monetaria única vigente

Un CashMovement no puede ser simultáneamente Collection y Payment.

### D-ARCH-056 — Inmutabilidad material del movimiento

Account, direction, amount, currency y effective date no se editan ordinariamente tras confirmación.

Correcciones usan mecanismos explícitos.

---

# 9. Idempotencia

## D-ARCH-057 — Idempotency request persistida

Toda mutación material puede usar:

- workspace;
- scope;
- idempotency_key;
- fingerprint;
- command_id;
- status/result.

La misma key + mismo payload devuelve/reconstruye mismo resultado.

La misma key + payload distinto falla.

## D-ARCH-058 — Web utiliza Idempotency-Key

Double click, retry HTTP, timeout o refresh recuperable reutilizan la misma key.

## D-ARCH-059 — WhatsApp Inbox persistente

Reentregas técnicas no vuelven a procesar materialmente el mismo mensaje.

## D-ARCH-060 — ProposalVersion exacta

Confirmar Proposal incluye `proposal_id + version`. Una versión obsoleta falla.

## D-ARCH-061 — ImportBatch + ImportItem

Cada proceso de importación tiene identidad propia y cada fila se traza.

## D-ARCH-062 — Hard dedupe solo con identidad fuerte

Mismo importe/fecha/descripción puede generar candidato, no dedupe automático.

## D-ARCH-063 — DocumentReceipt/Document separado de StoredBlob

Hash igual no implica misma recepción funcional.

## D-ARCH-064 — ProcessingRun

Retry técnico reutiliza run lógico; reprocesamiento intencional crea nuevo run/version.

---

# 10. Transacciones financieras canónicas

## Collection nueva e imputada

```text
BEGIN
claim idempotency
lock target Sales
validate
INSERT Collection
INSERT CashMovement
classify movement
INSERT CollectionSaleAllocation(s)
INSERT SalesCommission(s)
INSERT AuditEvent(s)
INSERT Outbox
mark idempotency result
COMMIT
```

## Movimiento existente → Collection

No crea otro CashMovement.

## Collection existente → nueva Allocation

No cambia Caja.

## Payment

Mismo patrón con Payment + CashMovement + Allocations aplicables.

## AccountTransfer

Atomicidad:

- AccountTransfer;
- OUT movement;
- IN movement;
- AuditEvent.

Una transferencia confirmada no puede tener una sola pierna.

## MonetaryReversal

Conserva movimiento original y crea movimiento compensatorio, revierte/supersede Allocations y genera ajustes correspondientes.

---

# 11. Audit

## D-ARCH-065
Audit material participa del mismo commit.

## D-ARCH-066
Se conserva orden lógico mediante correlation, causation, event ordinal y row versions.

## D-ARCH-067
JSONB es válido para metadata/raw/provider/provenance/audit snapshots, pero ningún importe o relación financiera central puede vivir solo en JSON.

## D-ARCH-068 — Transactional Outbox
Consecuencias post-commit se registran en Outbox.

## D-ARCH-069 — Inbox + Outbox / at-least-once
No se persigue exactly-once distribuido. Los consumidores son idempotentes.

## D-ARCH-070 — Retry policy
Se reintentan errores técnicos transitorios; no se trata un conflicto de dominio como fallo técnico.

## D-ARCH-071 — Índices tenant-aware
Los índices operacionales empiezan por tenant cuando corresponda.

## D-ARCH-072 — Projections en schema separado
`projections.*` no recibe Commands financieros.

## D-ARCH-073
Las identidades externas se conservan con namespace correcto.

## D-ARCH-074
Hard uniqueness documental solo cuando exista identidad determinista fuerte.

---

# 12. Auditoría técnica y financiera

## D-ARCH-075 — AuditEvent append-only
Una vez insertado un AuditEvent material, no se modifica ordinariamente.

## D-ARCH-076
Los triggers DB no son la semántica principal de auditoría.

## D-ARCH-077 — Actor histórico
Se conserva actor_id y snapshot mínimo cuando sea material.

## D-ARCH-078 — command_id / correlation_id / causation_id
Son conceptos distintos.

## D-ARCH-079 — event_ordinal
Permite reconstruir orden lógico dentro de un commit/flujo.

## D-ARCH-080 — before/after semántico
Se guarda snapshot de campos materiales, no dump indiscriminado de tablas.

## D-ARCH-081 — snapshot schema version
Ejemplo `sale.material.v1`.

## D-ARCH-082 — snapshot directo en hechos
Cuando un valor condiciona el cálculo histórico.

## D-ARCH-083 — configuración versionada
Cuando importa conocer qué configuración estaba activa en el tiempo.

## D-ARCH-084 — rule IDs versionados
Ejemplos:

- commission.proportional-net.v1;
- vat-calculation.v1;
- forecast.base-90d.v1.

## D-ARCH-085 — No bitemporal DB completa
Se reconstruye mediante effective/recorded/history/supersession/snapshots.

## D-ARCH-086
El historial visible es una presentación del audit trail.

## D-ARCH-087
Financial Audit y Security Audit permanecen separados.

---

# 13. Evidence y documentos

## D-ARCH-088 — Evidence con identidad propia

Tipos:

- USER_INPUT;
- MESSAGE;
- DOCUMENT;
- EXTERNAL_RECORD;
- OCR_RESULT;
- TRANSCRIPT;
- HUMAN_CONFIRMATION;
- SYSTEM_DERIVATION.

## D-ARCH-089
Evidence puede referenciar otro artefacto; no necesita duplicar bytes.

## D-ARCH-090 — Evidence links

Evidence se asocia a objetos mediante propósito y, cuando corresponda, `field_path`.

Esta decisión queda refinada por `D-ARCH-410`: las relaciones de Evidence materialmente relevantes se implementan mediante links tipados con FK, propiedad del módulo correspondiente. Las referencias lógicas polimórficas quedan reservadas para contextos transversales donde una FK física única no sea razonable, como la contextualización de `AuditEvent`.

## D-ARCH-091 — Contradicciones preservadas
Una Evidence posterior no borra la Evidence previa conflictiva.

## D-ARCH-092 — Document ≠ StoredBlob
Document es recepción funcional. StoredBlob son bytes.

## D-ARCH-093 — Object storage S3-compatible
No se almacenan PDFs/imágenes/audio ordinariamente como BYTEA en PostgreSQL.

## D-ARCH-094 — SHA-256
Hash sobre bytes originales exactos.

## D-ARCH-095 — keys inmutables
No se sobrescriben object keys.

## D-ARCH-096
WORM/Object Lock no es obligatorio en MVP.

## D-ARCH-097
Deduplicación física solo dentro del mismo workspace inicialmente.

## D-ARCH-098
Se conservan MIME declarado y detectado por separado.

## D-ARCH-099 — Blob primero, DB después
Se prefiere blob huérfano recuperable a Document oficial sin bytes.

## D-ARCH-100 — cleanup de huérfanos
Ventana inicial propuesta: 24 horas.

## D-ARCH-101 — integrity verification jobs
DB ↔ storage se verifica periódicamente.

## D-ARCH-102 — Malware scan fail-closed
PENDING/ERROR no entra al pipeline ordinario.

## D-ARCH-103 — derivados versionados
OCR, Transcript, thumbnails y demás derivados no sobrescriben versiones históricas usadas.

## D-ARCH-104 — DocumentUnit
Un Document puede originar varias unidades lógicas.

## D-ARCH-105 — sin URLs públicas permanentes
Acceso mediante autorización + signed URL corta.

## D-ARCH-106
Preview y Download pueden tener permisos diferentes.

## D-ARCH-107
Un Document puede ser más restrictivo que el objeto financiero relacionado.

## D-ARCH-108
TLS en tránsito y cifrado de object storage en reposo.

## D-ARCH-109 — retención técnica inicial

- RET-1 financial history: sin expiración automática;
- RET-2 Evidence material: acompaña retención del hecho;
- RET-3A interpretación usada: retención equivalente al hecho;
- RET-3B Proposal rechazada sin efecto: 180 días propuesta inicial;
- raw model request/response: máximo 30 días por defecto;
- RET-4 telemetría: definida más adelante.

## D-ARCH-110
La política jurídica de retención se desacopla de la arquitectura financiera.

## D-ARCH-111
DB y object storage se consideran conjuntamente para recuperación.

## D-ARCH-112
Exports son representaciones temporales, nunca fuente autoritativa.

---

# 14. Arquitectura IA

## D-ARCH-113 — IA periférica
El subsistema IA nunca forma parte del transactional core.

## D-ARCH-114 — Pipelines explícitos
No se adopta arquitectura de agentes autónomos para el core.

Capacidades típicas:

- InterpretSaleMessage;
- ExtractInvoice;
- ResolveCustomerCandidates;
- MatchInvoiceToSale;
- InterpretFinancialQuestion.

## D-ARCH-115 — AIGateway
Todo acceso a modelos/proveedores pasa por un gateway/adapters propios.

## D-ARCH-116
El Domain no conoce proveedor/modelo.

## D-ARCH-117 — Capability Registry
Cada capacidad IA tiene ID, schemas, policy/prompt version, provider config y evaluación.

## D-ARCH-118 — ProcessingRun
Cada ejecución persistible conserva capability, modelos, schema, tiempos, estado, coste y correlation.

## D-ARCH-119
Interpretación y normalización determinista se separan.

## D-ARCH-120 — Structured output obligatorio
Cada capability operacional usa schema cerrado.

## D-ARCH-121 — Schema Registry
Los schemas tienen IDs/versiones estables.

## D-ARCH-122 — ProposalField
Estados:

- PRESENT;
- NOT_PRESENT;
- UNREADABLE;
- AMBIGUOUS;
- CONFLICTING;
- NOT_APPLICABLE;
- DERIVED.

## D-ARCH-123
No hay confidence global único como autoridad.

## D-ARCH-124
Confidence del proveedor es una señal, no política financiera.

## D-ARCH-125 — ABSTAIN
Abstención es resultado de primera clase.

## D-ARCH-126 — Candidate generation server-side
El modelo no inventa IDs ni consulta toda la DB.

## D-ARCH-127 — Sin vector DB inicial
Candidatos mediante exact/fuzzy/history autorizada en PostgreSQL.

## D-ARCH-128 — ranking híbrido explicable
Deterministic signals + fuzzy/AI ranking con razones.

## D-ARCH-129
Compatibilidad determinista ocurre antes del ranking.

## D-ARCH-130 — Proposal lifecycle
Estados:

- PENDING;
- NEEDS_INPUT;
- READY_FOR_CONFIRMATION;
- ACCEPTED;
- CORRECTED_AND_ACCEPTED;
- REJECTED;
- SUPERSEDED;
- EXPIRED;
- FAILED.

## D-ARCH-131 — Preview calculado por dominio
El LLM no calcula impacto financiero oficial.

## D-ARCH-132 — Revalidación final
Confirmar Proposal no significa persistir payload sin volver a validar.

## D-ARCH-133 — Trust zones
Separación física/lógica:

- control;
- authorized context;
- untrusted input.

## D-ARCH-134 — sin tools genéricas de escritura
No `execute_sql`, `update_database` ni `create_any_financial_record`.

## D-ARCH-135
IDs/argumentos producidos por el modelo se consideran no confiables y se validan.

## D-ARCH-136 — AIContextBuilder
Contexto mínimo por workspace, actor, capability y tarea.

## D-ARCH-137
Output generativo también pasa autorización/policy.

## D-ARCH-138 — Natural language → Query Contract
Las preguntas financieras se traducen a consultas semánticas autorizadas.

## D-ARCH-139
No LLM-generated SQL contra producción.

## D-ARCH-140
Las explicaciones financieras se generan sobre resultados oficiales estructurados.

## D-ARCH-141
Si falla rendering generativo, el resultado financiero estructurado puede mostrarse igualmente.

## D-ARCH-142
OCR es capability independiente.

## D-ARCH-143
OCR/STT tienen fallback manual.

## D-ARCH-144
AI outage no impide operación financiera Web.

## D-ARCH-145
Fallback hierarchy por capability.

## D-ARCH-146
Multi-provider activo no es requisito inicial.

## D-ARCH-147
Retries IA limitados a errores técnicos apropiados.

## D-ARCH-148
Feature flags por capability.

## D-ARCH-149
Kill switch global de procesamiento IA.

## D-ARCH-150
Prompts/policies versionados.

## D-ARCH-151
Evaluación por capability y por campo.

## D-ARCH-152
Datasets de evaluación versionados.

## D-ARCH-153
Thresholds numéricos se calibran con dataset real, no se inventan ahora.

## D-ARCH-154
Promotion gate: offline eval → staging → canary/shadow → rollout.

## D-ARCH-155
No aprendizaje online automático.

## D-ARCH-156
Telemetría IA separada de auditoría financiera.

## D-ARCH-157
Cost/budget guardrails por capability.

## D-ARCH-158
Cache IA solo con input + authorized-context fingerprint + versions.

## D-ARCH-159
Minimización de datos frente a proveedores.

## D-ARCH-160
Egress de workers IA restringido; documentos no pueden instruir navegación arbitraria.

---

# 15. WhatsApp

## D-ARCH-161 — Meta WhatsApp Cloud API directa
Adapter propio; el dominio no conoce Meta.

## D-ARCH-162
No se hace depender la arquitectura de un SDK concreto.

## D-ARCH-163 — Webhook mínimo
Webhook verifica, persiste Inbox, encola y responde; no ejecuta flujo financiero complejo.

## D-ARCH-164
Payload no autenticado no crea Evidence/Proposal.

## D-ARCH-165
Identidad externa del proveedor deduplica reentregas.

## D-ARCH-166 — WhatsAppIdentity
Resolución:

`external sender → WhatsAppIdentity → User → Membership → Workspace → permissions`.

## D-ARCH-167
Número desconocido falla cerrado y no revela información empresarial.

## D-ARCH-168 — WAInteraction persistida
La conversación debe sobrevivir reinicios/varias instancias.

Estados funcionales conservados de BASE-10.

## D-ARCH-169
WAInteraction no contiene verdad financiera oficial.

## D-ARCH-170 — Expiración contextual
Referencias implícitas expiran después de 30 minutos de inactividad.

## D-ARCH-171 — Horizonte de reanudación
Proposal pendiente puede reanudarse conversacionalmente hasta 7 días; después requiere Review/Web/reconstrucción.

## D-ARCH-172
Concurrencia conversacional controlada mediante version/locking.

## D-ARCH-173
Orden por conversación preservado.

## D-ARCH-174
Media se copia inmediatamente a nuestro object storage.

## D-ARCH-175
Allowlist inicial: PDF/JPEG/PNG/audio compatible; CSV/XLSX permanecen Web.

## D-ARCH-176
Recibo financiero solo después del commit.

## D-ARCH-177
Outbound at-least-once con dedupe lógica.

## D-ARCH-178
Handoff Web usa token opaco y reautoriza.

---

# 16. Procesamiento asíncrono

## D-ARCH-179 — Una plataforma durable de jobs
No Kafka/event streaming en MVP.

Requisitos:

- durable delivery;
- at-least-once;
- delayed retry;
- priority;
- lease/visibility;
- dead-letter;
- worker horizontal.

## D-ARCH-180
La queue no es fuente única de verdad.

## D-ARCH-181
Workers no implementan reglas financieras paralelas ni escriben tablas arbitrariamente.

## D-ARCH-182
Retry con exponential backoff + jitter.

## D-ARCH-183
Dead Letter debe producir estado visible/operable cuando afecte procesos funcionales.

## D-ARCH-184
Retry técnico y Reprocess intencional son distintos.

## D-ARCH-185 — Scheduler ligero
Clock → detect due work → enqueue idempotent jobs.

## D-ARCH-186
Recurring occurrences se generan al menos 90 días hacia adelante.

El scheduler nunca las materializa automáticamente como Expense.

## D-ARCH-187
Forecast no requiere cron completo obligatorio.

---

# 17. Imports

## D-ARCH-188 — Importación bancaria en dos fases
Upload/parse → review/commit.

## D-ARCH-189
Parser/mapping versionados.

## D-ARCH-190 — ImportSource con authority level
Una fuente puede ser:

- MONETARY_AUTHORITATIVE;
- UNTRUSTED_DATA.

Solo una fuente configurada como monetariamente autoritativa puede generar CashMovements determinísticamente tras confirmación del batch/source.

## D-ARCH-191
Batch grande se procesa por chunks idempotentes, no una única transacción gigante.

## D-ARCH-192 — tres niveles de dedupe

1. identidad externa fuerte → hard dedupe;
2. mismo ImportItem → idempotencia;
3. similaridad económica → candidato.

## D-ARCH-193
BankFeedAdapter futuro reutiliza el mismo pipeline normalizado de Treasury.

## D-ARCH-194
No se crea un scheduler genérico de digests/notificaciones en MVP.

## D-ARCH-195
Rate limiting propio para WhatsApp/capabilities.

## D-ARCH-196
Backpressure: ingestion puede continuar aunque IA esté lenta, dentro de límites seguros.

## D-ARCH-197
Fairness/concurrency limits por workspace.

## D-ARCH-198
Projection rebuild es job de maintenance.

## D-ARCH-199
Stuck jobs se detectan mediante leases/timeouts y son retomables idempotentemente.

---

# 18. API y backend

## D-ARCH-200
Una única Application API sirve Web, WhatsApp, workers e integraciones.

## D-ARCH-201 — HTTP JSON
API principal del MVP.

## D-ARCH-202 — REST pragmático + Commands explícitos
No CRUD arbitrario de estados financieros.

## D-ARCH-203
Versionado `/api/v1`.

## D-ARCH-204
API pública futura no equivale automáticamente a toda la Web API.

## D-ARCH-205
Cada Command conserva command_id, workspace, actor, channel, correlation e idempotency.

## D-ARCH-206 — Preview separado del commit
Operaciones materiales con impacto muestran Preview.

## D-ARCH-207
Preview no reserva ni modifica realidad.

## D-ARCH-208
Preview puede tener identidad/fingerprint/source versions.

## D-ARCH-209
Commands materiales expuestos al cliente usan `Idempotency-Key`.

## D-ARCH-210
Expected version/ETag para mutaciones de recursos existentes.

## D-ARCH-211
Contrato uniforme de errores con `code` estable y correlation ID.

Familias:

- VALIDATION_ERROR;
- AUTHENTICATION_REQUIRED;
- FORBIDDEN;
- NOT_FOUND;
- CONCURRENCY_CONFLICT;
- DOMAIN_CONFLICT;
- IDEMPOTENCY_CONFLICT;
- RECONFIRM_REQUIRED;
- PROCESSING_PENDING;
- EXTERNAL_DEPENDENCY_ERROR;
- INTERNAL_ERROR.

## D-ARCH-212
Money no viaja como floating point.

## D-ARCH-213
Cursor pagination principal.

Default 50; máximo inicial 200 salvo endpoint específico.

## D-ARCH-214
Filtros estructurados en query parameters.

## D-ARCH-215
Global Search transversal y read-only.

## D-ARCH-216
PostgreSQL cubre search MVP; no Elasticsearch/OpenSearch inicial.

## D-ARCH-217
Los detalles retornan View Models, no ORM entities crudas.

## D-ARCH-218
Backend puede retornar `allowed_actions`; el Command vuelve a autorizar.

---

# 19. Frontend

## D-ARCH-219
Frontend orientado a API/server state, sin dominio financiero propio.

## D-ARCH-220
Separación estricta server state vs client state.

## D-ARCH-221
No store global pesado como fuente de toda la DB.

## D-ARCH-222 — Draft → Preview → Confirm

El Draft no crea verdad.

Preview viene del backend.

Success solo tras commit.

## D-ARCH-223
Después del commit se invalidan/refrescan dominios afectados, no se actualizan manualmente seis estados locales.

## D-ARCH-224
HTTP refetch/polling primero; WebSocket no obligatorio inicialmente.

## D-ARCH-225
Optimistic UI prohibida para operaciones financieras materiales.

## D-ARCH-226
No generic persistent FinancialDraft en MVP.

## D-ARCH-227
Responsive mediante progressive disclosure, sin ocultar impacto/certeza/warnings esenciales.

## D-ARCH-228
Cada objeto material tiene ruta canónica estable.

## D-ARCH-229
Filtros/drill-down relevantes viven en URL.

## D-ARCH-230
Se distinguen Loading, Submitting y Processing.

## D-ARCH-231
Error boundaries aíslan fallos secundarios cuando sea seguro.

## D-ARCH-232
Confirmed/Estimated/Proposed se distinguen explícitamente en contratos/presentación.

## D-ARCH-233
No BFF separado como servicio en MVP.

## D-ARCH-234
SSR/CSR no determina la autoridad; la verdad vive backend-side.

## D-ARCH-235
Frontend modular por features de experiencia.

## D-ARCH-236
Contrato API machine-readable y tipos sincronizados.

## D-ARCH-237
Browser nunca recibe secretos permanentes.

## D-ARCH-238
WCAG AA como objetivo Web.

## D-ARCH-239
i18n-ready; español inicialmente.

---

# 20. Seguridad

## D-ARCH-240 — Defensa en profundidad

Cadena:

`Identity → Session → Workspace isolation → Authorization → Channel policy → Application validation → Domain invariants → DB constraints/RLS → Audit`.

## D-ARCH-241 — IdP administrado compatible con OIDC
No se implementan passwords/MFA propios salvo razón posterior.

## D-ARCH-242 — Membership
User puede pertenecer conceptualmente a distintos workspaces.

## D-ARCH-243
No self-signup empresarial abierto; onboarding por invitación controlada.

## D-ARCH-244 — Roles visibles + capabilities internas

Roles MVP:

- ADMIN;
- OPERATOR;
- SELLER;
- OWNER.

## D-ARCH-245
Solo overrides/grants sensibles cerrados; no permission builder genérico.

## D-ARCH-246
Seller scope se resuelve desde User/Membership/Seller asociado.

## D-ARCH-247 — ActorContext
Incluye user, workspace, membership, role, capabilities, scopes, auth assurance y session.

## D-ARCH-248 — PostgreSQL RLS
Segunda barrera para tenant isolation.

## D-ARCH-249
Runtime DB role no es owner, superuser ni BYPASSRLS.

## D-ARCH-250 — Sesión server-side con cookie opaca
No bearer token en localStorage.

## D-ARCH-251
Idle timeout inicial: 30 min.
Absolute lifetime inicial: 12 h.

## D-ARCH-252
Cambios de acceso revocan/invalidan contexto antiguo.

## D-ARCH-253 — MFA obligatorio
Preferencia:

1. passkey/WebAuthn;
2. TOTP fallback.

## D-ARCH-254 — Step-up
Acciones sensibles requieren autenticación reciente, ventana inicial 10 min.

## D-ARCH-255
Recovery principalmente delegado al IdP.

## D-ARCH-256
CSRF explícito para métodos mutantes.

## D-ARCH-257
Same-origin por defecto; CORS allowlisted si fuera necesario.

## D-ARCH-258
Escape contextual y tratamiento de todo contenido recibido como no confiable.

## D-ARCH-259
CSP restrictiva.

## D-ARCH-260
No arbitrary URL fetching; reduce SSRF.

## D-ARCH-261
Upload limits por capability/tipo.

## D-ARCH-262
Parsing/OCR en workers aislados con recursos limitados.

## D-ARCH-263
Cifrado de infraestructura en DB, storage y backups.

## D-ARCH-264
Secrets en secret manager centralizado.

## D-ARCH-265
Webhook WhatsApp con autenticidad, limits, Inbox y async.

## D-ARCH-266
Endpoints internos protegidos mediante queue/service identities/private networking.

## D-ARCH-267
Rate limiting multicapa.

## D-ARCH-268
Bulk exports son acciones sensibles.

## D-ARCH-269 — SecurityAuditEvent
Separado de FinancialAudit.

## D-ARCH-270
Logging minimizado y sin secretos/payloads completos.

## D-ARCH-271 — Data classification

- DATA-1 Public;
- DATA-2 Internal;
- DATA-3 Confidential;
- DATA-4 Restricted.

## D-ARCH-272
Membership lifecycle explícito: INVITED, ACTIVE, SUSPENDED, DEACTIVATED.

## D-ARCH-273
Vinculación WhatsApp desde Web autenticada + MFA/challenge.

## D-ARCH-274
Errores externos seguros: code + safe message + correlation.

## D-ARCH-275
Supply-chain: lockfiles, vulnerability scan, secret scan, SAST, imágenes versionadas, sin `latest`.

## D-ARCH-276
Tests obligatorios de tenant isolation.

## D-ARCH-277 — OWASP ASVS 5.0 Level 2
Baseline verificable de seguridad del MVP.

---

# 21. Observabilidad

## D-ARCH-278 — OpenTelemetry
Contrato estándar para traces, metrics y logs correlacionables.

## D-ARCH-279
Collector entre aplicaciones y backend de observabilidad cuando corresponda.

## D-ARCH-280
Logs, Metrics y Traces son señales distintas y no sustituyen Audit.

## D-ARCH-281
Logs estructurados JSON en producción.

## D-ARCH-282
Correlation ID atraviesa HTTP, Commands, Outbox, Workers y proveedores.

## D-ARCH-283
Traces en HTTP, Commands, Queries relevantes, DB, queues y proveedores.

## D-ARCH-284
Sampling configurable; errores/lentos priorizados. Audit nunca sampleado.

## D-ARCH-285
SLI de disponibilidad cuenta requests elegibles; 4xx/403/409 esperados no son indisponibilidad.

## D-ARCH-286
Freshness p95 de projections operativas normales: objetivo ≤5 s; menos críticas ≤30 s.

## D-ARCH-287
Error budgets vinculados a SLOs.

## D-ARCH-288
Alertas por impacto/burn-rate, no por cada error aislado.

## D-ARCH-289 — FinancialIntegrityMonitor
Detecta invariantes rotas, alerta y crea incidencia; nunca autocorrige.

## D-ARCH-290
Separación `/live` y `/ready`.

## D-ARCH-291
Un scheduler lógico activo con lease/leader election.

---

# 22. Backup y recuperación

## D-ARCH-292 — PostgreSQL managed con PITR continuo

Producción requiere automated backups + WAL/PITR.

## D-ARCH-293
Ventana inicial PITR: 35 días.

## D-ARCH-294
Backup lógico diario complementario.

Retención inicial:

- diarios 35 días;
- mensuales 12 meses.

## D-ARCH-295
Backups fuera del mismo failure domain/credencial/lifecycle que producción.

## D-ARCH-296
Object storage también forma parte de DR y requiere versioning/replication/backup equivalente.

## D-ARCH-297 — Runbook de recuperación
Pasos versionados y operables.

## D-ARCH-298
Restore manifest relaciona release, schema, migration y config.

## D-ARCH-299 — Restore drills

- daily backup health;
- monthly restore test;
- quarterly full restore drill;
- semiannual disaster simulation.

---

# 23. Entornos y despliegue

## D-ARCH-300
Entornos mínimos:

- local;
- test/CI;
- staging;
- production.

## D-ARCH-301
Staging replica semántica de producción aunque no escala.

## D-ARCH-302
Infrastructure as Code.

## D-ARCH-303
API/Worker/Scheduler containerizados/reproducibles.

## D-ARCH-304
API stateless respecto del estado material.

## D-ARCH-305
Producción redundante dentro de la región/plataforma cuando sea posible.

## D-ARCH-306
PostgreSQL production managed.

## D-ARCH-307
Migrations versionadas y revisables.

## D-ARCH-308
Expand/contract para cambios de schema.

## D-ARCH-309
Backfills grandes por chunks idempotentes, no migrations bloqueantes.

## D-ARCH-310
Rolling deployments inicialmente.

## D-ARCH-311
Rollback rápido de aplicación; no reverse migration destructiva automática.

## D-ARCH-312
CI/CD mínimo:

- format/lint;
- typecheck;
- unit;
- domain;
- security scans;
- integration;
- migration validation;
- build immutable;
- staging;
- smoke;
- production.

## D-ARCH-313
Feature flags para features de riesgo.

## D-ARCH-314
Separación code / config no secreta / secrets / configuración financiera.

## D-ARCH-315
Una región primaria en MVP.

## D-ARCH-316
Escalado API por CPU/memoria/concurrency/latency.

## D-ARCH-317
Connection pooling controlado contra capacidad de PostgreSQL.

## D-ARCH-318
Slow query visibility y timeouts.

## D-ARCH-319
Circuit breakers para proveedores externos cuando sea útil.

## D-ARCH-320 — Retención de telemetría inicial

- application/infra logs: 30 días;
- full traces: 14 días;
- metrics alta resolución: 90 días;
- error tracking: 90 días;
- SecurityAuditEvent: 365 días mínimo técnico inicial.

Financial Audit no participa de esta expiración.

## D-ARCH-321
Sampling/retention/cardinality control para costes de observabilidad.

## D-ARCH-322
Proceso formal de incidentes SEV-0/1 con timeline, impacto, mitigación y postmortem.

## D-ARCH-323
Modo READ_ONLY/MAINTENANCE si escribir no es seguro.

---

# 24. Invariantes arquitectónicas consolidadas

## 24.1. Dominio

### INV-ARCH-001
Solo Treasury crea CashMovement.

### INV-ARCH-002
Una operación monetaria confirmada referencia una única realidad monetaria efectiva.

### INV-ARCH-003
Clasificar/imputar CashMovement existente no crea otro movimiento.

### INV-ARCH-004
Invoice no crea automáticamente Sale/Expense.

### INV-ARCH-005
AIProposal nunca es fuente financiera.

### INV-ARCH-006
Receivable/Payable no se crean mediante Command.

### INV-ARCH-007
Estados derivados no disponen de `setStatus`.

### INV-ARCH-008
Allocation solo existe en combinaciones autorizadas.

### INV-ARCH-009
Allocation material reemplazada conserva antecedente.

### INV-ARCH-010
Todo movimiento pertenece exactamente a Workspace y FinancialAccount.

### INV-ARCH-011
Transferencia confirmada consta de dos CashMovements.

### INV-ARCH-012
EconomicAdjustment no crea CashMovement.

### INV-ARCH-013
Refund/MonetaryReversal real sí crea movimiento correspondiente.

### INV-ARCH-014
Auditoría financiera material y hecho confirmado comparten commit.

### INV-ARCH-015
Projection materializada puede eliminarse/regenerarse sin pérdida de verdad.

### INV-ARCH-016
Un módulo no muta las tablas autoritativas de otro fuera de sus contratos/orquestación.

---

## 24.2. Persistencia

### INV-DB-001
Todo dato tenant-owned contiene workspace_id.

### INV-DB-002
FK tenant-owned no cruza workspaces.

### INV-DB-003
No existen importes oficiales en floating point.

### INV-DB-004
Money oficial usa moneda base del workspace en MVP.

### INV-DB-005
CashMovement confirmado no se elimina ordinariamente.

### INV-DB-006
CashMovement tiene máximo una clasificación monetaria vigente.

### INV-DB-007
Imputar movimiento existente no crea otro.

### INV-DB-008
Allocation activa respeta source/target permitido.

### INV-DB-009
Suma de Allocations activas no supera source/target.

### INV-DB-010
Relación reemplazada conserva predecesora.

### INV-DB-011
Command financiero exitoso y Audit obligatorio comparten commit.

### INV-DB-012
Una idempotency key no produce dos Commands materiales.

### INV-DB-013
Misma key + payload distinto falla.

### INV-DB-014
Evento externo ya procesado no genera nuevo efecto material.

### INV-DB-015
Hash documental igual no implica identidad funcional igual.

### INV-DB-016
Retry técnico no equivale a reprocess intencional.

### INV-DB-017
ProposalVersion solo se confirma por versión exacta vigente.

### INV-DB-018
Projections no reciben Commands financieros.

### INV-DB-019
JSONB nunca es única representación de relaciones/importes financieros materiales.

### INV-DB-020
Fecha efectiva y fecha de registro permanecen distinguibles.

---

## 24.3. Audit y Document

### INV-AUD13-001
AuditEvent material es append-only.

### INV-AUD13-002
Evento material confirmado comparte commit con hecho.

### INV-AUD13-003
Corrección material conserva before/after suficiente.

### INV-AUD13-004
Consecuencia determinista material identifica regla/version.

### INV-AUD13-005
Actor histórico no depende del perfil actual.

### INV-AUD13-006
Operación compuesta conserva command/correlation/causation.

### INV-AUD13-007
Estados derivados no generan historia financiera paralela.

### INV-AUD13-008
Historial visible es projection del Audit Trail.

### INV-AUD13-009
Export no participa en cálculos oficiales.

### INV-DOC13-001
Document != StoredBlob.

### INV-DOC13-002
Original no se sobrescribe.

### INV-DOC13-003
Original tiene hash, tamaño y ubicación verificable.

### INV-DOC13-004
Hash igual no implica identidad funcional igual.

### INV-DOC13-005
Deduplicar bytes no fusiona Documents.

### INV-DOC13-006
Derivado referencia original y ProcessingRun.

### INV-DOC13-007
Derivado histórico usado no se sobrescribe.

### INV-DOC13-008
Archivo sin malware scan satisfactorio no entra al pipeline.

### INV-DOC13-009
URL nunca constituye autorización.

### INV-DOC13-010
Preview y Download pueden tener permisos distintos.

### INV-DOC13-011
Evidence contradictoria no elimina demás Evidence.

### INV-DOC13-012
Document puede respaldar varias unidades lógicas.

### INV-DOC13-013
Document registrado debe tener bytes verificables o generar incidencia.

### INV-DOC13-014
Eliminar recepción no elimina blob aún referenciado.

---

## 24.4. IA

### INV-AI13-001
Modelo nunca escribe hechos financieros.

### INV-AI13-002
Salida operacional IA pasa schema cerrado.

### INV-AI13-003
Salida válida sigue siendo no confiable para dominio.

### INV-AI13-004
Modelo no selecciona entidad fuera del conjunto autorizado.

### INV-AI13-005
Contenido documental/mensaje nunca adquiere privilegios.

### INV-AI13-006
No tool genérica de SQL/mutación financiera.

### INV-AI13-007
Contexto IA se construye explícitamente por workspace/actor/capability.

### INV-AI13-008
Cálculo financiero oficial nunca procede del LLM.

### INV-AI13-009
Respuesta natural financiera se basa en resultado oficial estructurado.

### INV-AI13-010
ABSTAIN es resultado válido.

### INV-AI13-011
Proposal conserva modelo/pipeline/schema/policy relevantes.

### INV-AI13-012
Cambiar modelo no modifica hechos históricos.

### INV-AI13-013
Reprocesar Evidence no reconfirma operaciones.

### INV-AI13-014
Corrección humana no provoca aprendizaje online automático.

### INV-AI13-015
Cada capability puede deshabilitarse sin detener core.

### INV-AI13-016
Caída IA no impide operación manual Web.

### INV-AI13-017
Prompt injection no altera permisos/schemas/reglas.

### INV-AI13-018
Confidence no sustituye confirmación.

### INV-AI13-019
Candidato incompatible determinísticamente no puede ganar ranking.

### INV-AI13-020
Proposal obsoleta no puede confirmarse.

---

## 24.5. Async / WhatsApp / Imports

### INV-ASYNC-001
Queue nunca es fuente única de verdad.

### INV-ASYNC-002
Todo job relevante referencia registro persistido.

### INV-ASYNC-003
Worker no evita Application Layer para modificar hechos.

### INV-ASYNC-004
Retry técnico no crea nuevo hecho material.

### INV-ASYNC-005
Dead-letter funcionalmente relevante no queda invisible.

### INV-ASYNC-006
RecurringOccurrence nunca se materializa automáticamente como Expense.

### INV-ASYNC-007
Paso del tiempo nunca crea CashMovement.

### INV-ASYNC-008
Fallo IA/OCR no elimina Evidence original.

### INV-ASYNC-009
Projection puede reconstruirse.

### INV-ASYNC-010
Importar realidad monetaria existente no la duplica.

### INV-WA13-001
Webhook no autenticado no alcanza interpretación financiera.

### INV-WA13-002
External message identity se procesa materialmente una vez.

### INV-WA13-003
WAInteraction, AIProposal y hecho financiero son persistencias distintas.

### INV-WA13-004
Solo una Proposal/version enfocada acepta confirmación corta.

### INV-WA13-005
Tras 30 min no se usan referencias implícitas antiguas.

### INV-WA13-006
Reanudar reconstruye preview y revalida.

### INV-WA13-007
Interacción completada no congela lifecycle posterior del hecho.

### INV-WA13-008
Recibo solo después de commit.

### INV-WA13-009
Fallo de recibo no altera hecho.

### INV-WA13-010
Archivo WhatsApp se copia a storage propio antes de procesamiento.

### INV-WA13-011
Handoff Web no transporta autorización.

### INV-WA13-012
Una conversación no ejecuta dos Commands materiales contextualmente dependientes a la vez.

### INV-IMP13-001
ImportBatch conserva origen y actor.

### INV-IMP13-002
Fila conserva raw input y normalización.

### INV-IMP13-003
Reprocesar Batch no duplica efectos.

### INV-IMP13-004
Hard dedupe exige identidad determinista.

### INV-IMP13-005
Similaridad económica solo genera candidato.

### INV-IMP13-006
Fuente no autoritativa no crea Caja automáticamente.

### INV-IMP13-007
Fila bancaria confirmada puede crear Caja sin clasificación.

### INV-IMP13-008
Clasificación posterior no vuelve a mover Caja.

### INV-IMP13-009
Batch puede completar parcialmente sin ocultar errores.

### INV-IMP13-010
Bank integrations futuras usan mismo Treasury pipeline.

---

## 24.6. API y Frontend

### INV-API-001
No existe Command para editar estado derivado directamente.

### INV-API-002
Operación material expone semántica de dominio, no CRUD arbitrario.

### INV-API-003
Commands materiales aceptan idempotencia.

### INV-API-004
Mutación stale no aplica last-write-wins.

### INV-API-005
Preview no crea/reserva verdad.

### INV-API-006
Commit revalida estado autoritativo.

### INV-API-007
Cambio material Preview→Commit requiere nueva decisión.

### INV-API-008
Money no usa floating point oficial.

### INV-API-009
Fechas financieras y timestamps no se confunden.

### INV-API-010
Query no modifica dominio.

### INV-API-011
Search no concilia ni clasifica.

### INV-API-012
API no revela objetos fuera de scope.

### INV-API-013
Error tiene code estable + correlation.

### INV-API-014
View Model no es segunda verdad.

### INV-FE-001
Editar campo material invalida Preview.

### INV-FE-002
No optimistic success financiero.

### INV-FE-003
Double submit reutiliza misma idempotency key.

### INV-FE-004
Frontend no calcula estados oficiales.

### INV-FE-005
Frontend no decide autorización.

### INV-FE-006
Después de commit se vuelve a leer autoridad.

### INV-FE-007
Estados multidimensionales permanecen separados.

### INV-FE-008
Certeza no depende solo de color.

### INV-FE-009
Filtros/drill-down preservan semántica.

### INV-FE-010
Una ruta canónica identifica un único objeto material.

### INV-FE-011
Server state y client draft no se confunden.

### INV-FE-012
Error IA secundaria no convierte Query financiera exitosa en error financiero.

### INV-FE-013
Handoff WhatsApp no evita reautorización.

### INV-FE-014
Document nunca se sirve mediante URL pública permanente.

---

## 24.7. Seguridad

### INV-SEC-001
Datos cliente no determinan autoridad por sí solos.

### INV-SEC-002
Queries y Commands se autorizan.

### INV-SEC-003
Todo tráfico autenticado usa HTTPS.

### INV-SEC-004
No SQL por concatenación no confiable.

### INV-SEC-005
Workspace mantiene al menos un Admin activo.

### INV-SEC-006
Una identidad WhatsApp activa pertenece máximo a un User.

### INV-SEC-007
Caches/projections preservan tenant scope.

### INV-SEC-008
Conocer UUID no concede acceso.

### INV-SEC-009
UI nunca es barrera de autorización.

### INV-SEC-010
RLS no reemplaza autorización funcional.

### INV-SEC-011
Runtime DB role no salta RLS.

### INV-SEC-012
Desactivar Membership invalida Web y WhatsApp.

### INV-SEC-013
Cambiar privilegios invalida contextos anteriores.

### INV-SEC-014
MFA obligatorio para acceso Web operativo.

### INV-SEC-015
Acciones sensibles pueden exigir step-up.

### INV-SEC-016
Session tokens no viven en localStorage.

### INV-SEC-017
GET no modifica realidad financiera.

### INV-SEC-018
Contenido recibido se renderiza como no confiable.

### INV-SEC-019
Archivo no escaneado no entra a pipeline ordinario.

### INV-SEC-020
Webhook no autenticado no crea Evidence/Proposal.

### INV-SEC-021
Secrets no están en código/tablas financieras.

### INV-SEC-022
Logs no son copia desprotegida de datos.

### INV-SEC-023
Storage objects son privados.

### INV-SEC-024
Signed URL no amplía permisos.

### INV-SEC-025
LLM nunca aumenta scope.

### INV-SEC-026
Candidates IA se filtran antes de enviarlos.

### INV-SEC-027
Bulk export es operación sensible auditada.

### INV-SEC-028
Projection no rompe tenant isolation.

### INV-SEC-029
SecurityAudit y FinancialAudit permanecen distintos.

### INV-SEC-030
Operación cross-workspace administrativa usa identity explícitamente privilegiado separado del runtime.

---

## 24.8. Observabilidad, DR y deployment

### INV-OBS-001
Importes financieros no son labels de métricas.

### INV-OBS-002
AuditEvent nunca depende de sampling.

### INV-OBS-003
Correlation atraviesa async.

### INV-OBS-004
Trace ID y correlation ID no son necesariamente iguales.

### INV-OBS-005
Logs no contienen secretos.

### INV-OBS-006
Incidencia financiera se explica desde Domain/Audit, no solo logs.

### INV-OBS-007
Fallo externo distinguible de fallo core.

### INV-OBS-008
Alertas de integridad no autocorrigen hechos.

### INV-OBS-009
Health no considera IA requisito para Web estructurada.

### INV-OBS-010
Cardinalidad de observabilidad controlada.

### INV-DR-001
Backup no probado no se considera suficiente.

### INV-DR-002-R1
La verdad financiera y metadata autoritativa tienen RPO objetivo ≤5 min. Los bytes documentales ante pérdida completa de región tienen RPO objetivo ≤15 min.

### INV-DR-003
RTO objetivo ≤4 h.

### INV-DR-004
PITR + object storage forman estrategia de recovery.

### INV-DR-005
Backups fuera del failure domain principal.

### INV-DR-006
Restore exige integrity checks.

### INV-DR-007
PITR no corrige una operación individual equivocada.

### INV-DR-008
Restore conserva compatibilidad schema/application.

### INV-DR-009
Originales documentales forman parte de recovery.

### INV-DR-010
Restore drills periódicos.

### INV-DEP-001
Producción no se copia sin anonimización a dev ordinario.

### INV-DEP-002
Staging/production tienen infra y credentials separadas.

### INV-DEP-003
Schema changes mediante migrations versionadas.

### INV-DEP-004
Runtime normal no ejecuta migrations manuales.

### INV-DEP-005
Deploy tolera expand/contract.

### INV-DEP-006
Artefactos de release son inmutables.

### INV-DEP-007
Rollback app no implica reverse migration destructiva automática.

### INV-DEP-008
Producción se despliega desde CI/CD autorizado.

### INV-DEP-009
API es stateless respecto de estado material.

### INV-DEP-010
Worker y API escalan independientemente.

### INV-DEP-011
Un scheduler lógico activo.

### INV-DEP-012
Región no determina timezone funcional.

### INV-DEP-013
Dependencia externa degradada no derriba innecesariamente el core.

### INV-DEP-014
Release se relaciona con commit y migration version.

---

# 25. Arquitectura lógica consolidada

```text
                               ┌──────────────────────────┐
                               │          USERS           │
                               └────────────┬─────────────┘
                                            │
                   ┌────────────────────────┼─────────────────────┐
                   │                        │                     │
                   ▼                        ▼                     ▼
               Web App                WhatsApp Meta         Future integrations
                   │                        │                     │
                   └──────────────┬─────────┴───────────────┬────┘
                                  ▼                         │
                         ┌──────────────────┐                │
                         │ Interfaces/API   │◄───────────────┘
                         └────────┬─────────┘
                                  │
                                  ▼
                         ┌──────────────────┐
                         │ Application      │
                         │ Commands/Queries │
                         │ Authorization    │
                         │ Transactions     │
                         └────────┬─────────┘
                                  │
       ┌──────────────────────────┼──────────────────────────────┐
       │                          │                              │
       ▼                          ▼                              ▼
┌──────────────┐           ┌──────────────┐              ┌──────────────┐
│ Sales        │           │ Expenses     │              │ Documents    │
└──────┬───────┘           └──────┬───────┘              └──────┬───────┘
       │                          │                              │
       └──────────────┬───────────┴───────────────┬──────────────┘
                      ▼                           ▼
              ┌──────────────┐             ┌──────────────┐
              │Reconciliation│             │ Treasury     │
              │+ Allocations │             │ money truth  │
              └──────┬───────┘             └──────┬───────┘
                     │                            │
              ┌──────▼───────┐             ┌──────▼───────┐
              │ Commissions  │             │ Tax          │
              └──────────────┘             └──────────────┘

       ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
       │ AI/Proposals │ │ Imports      │ │ Audit        │
       └──────────────┘ └──────────────┘ └──────────────┘

       Planning / Review / Dashboard = read/projection concerns
```

Persistencia:

```text
Application/Domain
        │
        ▼
Managed PostgreSQL
 strong transaction
 RLS + constraints
        │
        ├── facts
        ├── allocations
        ├── audit
        ├── idempotency
        ├── inbox/outbox
        └── projections
```

Procesamiento periférico:

```text
Documents / Webhooks / Imports
           │
           ▼
      Durable Jobs
           │
           ▼
         Workers
     ┌─────┼─────┐
     ▼     ▼     ▼
   OCR    STT    AI
     │     │     │
     └─────┴─────┘
           │
           ▼
      AIProposal
           │
           ▼
   human confirmation
           │
           ▼
 Application Command
```

Documentos:

```text
Input
  ↓
private quarantine
  ↓
hash + StoredBlob + Document + Evidence
  ↓
malware scan
  ↓
derived processing
```

Observabilidad:

```text
API / Worker / Scheduler
          │
          ▼
   OpenTelemetry
          │
          ▼
      Collector
     ┌────┼────┐
     ▼    ▼    ▼
    Logs Metrics Traces
```

Recovery:

```text
PostgreSQL PITR ────────┐
                        ├── isolated restore
Object storage backup ──┘
                        │
                        ▼
            integrity verification
                        │
                        ▼
                 production
```

---

---

# 26. Bloque 10 — Stack tecnológico concreto

El stack se selecciona contra las restricciones `C-ARCH-*`, NFR e invariantes anteriores. La tecnología sirve a la arquitectura; no redefine la semántica financiera.

## 26.1. Resumen del stack

| Área | Decisión |
|---|---|
| Lenguaje | TypeScript strict |
| Runtime backend | Node.js 24 LTS |
| Monorepo | pnpm workspaces + Turborepo |
| Backend | NestJS 12 + Fastify |
| Schemas/validación | Zod |
| Base de datos | PostgreSQL 18.x |
| PostgreSQL gestionado | Amazon RDS PostgreSQL Multi-AZ |
| Acceso DB | Drizzle ORM + `pg` + SQL explícito |
| Frontend | React 19 + Vite 8.x |
| Router | TanStack Router |
| Server state | TanStack Query |
| Tablas | TanStack Table |
| Formularios | React Hook Form + Zod |
| CSS/UI base | Tailwind CSS 4 + shadcn/ui editable |
| Contrato API | OpenAPI + cliente TypeScript generado |
| Cloud principal | AWS |
| Compute | ECS Fargate |
| Edge/frontend | CloudFront + S3 privado + ALB |
| Jobs | Amazon SQS |
| Scheduler | proceso propio ligero sobre PostgreSQL + ECS |
| Identity Provider | WorkOS AuthKit |
| Sesiones | sesión opaca ControlPyme persistida server-side |
| Documentos | Amazon S3 + SSE-KMS + Versioning |
| Malware | GuardDuty Malware Protection for S3 |
| OCR | Amazon Textract |
| LLM | OpenAI Responses API |
| STT | OpenAI Audio Transcriptions API |
| WhatsApp | Meta WhatsApp Cloud API directa |
| Secrets | AWS Secrets Manager + KMS |
| Observabilidad | OpenTelemetry + ADOT + CloudWatch/X-Ray + Sentry |
| IaC | OpenTofu |
| CI/CD | GitHub Actions + OIDC hacia AWS |
| Search MVP | PostgreSQL + `pg_trgm`/`unaccent` |

No se incorporan inicialmente Redis, Kafka, RabbitMQ, Kubernetes, Elasticsearch/OpenSearch, vector DB, GraphQL, gRPC para frontend, Temporal, event sourcing ni microservicios.

## D-ARCH-324 — TypeScript end-to-end

Backend y frontend utilizan TypeScript con modo estricto. Compartir lenguaje permite sincronizar contratos y tooling sin trasladar reglas financieras al navegador.

`any` no es admisible en contratos financieros salvo frontera externa explícitamente no tipada y validada inmediatamente.

## D-ARCH-325 — Node.js 24 LTS

Producción utiliza la rama Node 24 LTS con patches de seguridad aprobados. Cambiar de major requiere ADR y gates.

## D-ARCH-326 — pnpm workspaces + Turborepo

Monorepo inicial:

```text
controlpyme/
├── apps/
│   ├── web
│   ├── api
│   ├── worker
│   └── scheduler
├── packages/
│   ├── contracts
│   ├── shared-kernel
│   ├── config
│   └── observability
├── backend/
│   └── <modules>
├── tests/
├── evals/
├── performance/
└── infra/
```

Un repositorio no significa dependencia libre entre módulos.

## D-ARCH-327 — NestJS 12

NestJS organiza módulos, DI, guards, interceptors, controllers, OpenAPI y entrypoints API/worker/scheduler. El Domain permanece framework-independent.

## D-ARCH-328 — Fastify como HTTP adapter

Nest ejecuta sobre Fastify. No se adopta Express como adapter principal.

## D-ARCH-329 — Zod como schema runtime principal

Zod valida requests/responses/configuración/AI structured outputs y formularios. Los schemas de transporte no sustituyen aggregates ni Value Objects del dominio.

## D-ARCH-330 — PostgreSQL 18.x

La major aprobada es PostgreSQL 18; producción utiliza el último minor validado por CI/staging.

## D-ARCH-331 — Amazon RDS PostgreSQL Multi-AZ

RDS ofrece PostgreSQL administrado, HA, backups y PITR. Aurora no es necesario en el envelope inicial.

## D-ARCH-332 — Drizzle ORM + `pg` + SQL explícito

Drizzle aporta tipado y migrations sin ocultar PostgreSQL. Se permite SQL explícito para RLS, `FOR UPDATE`, advisory locks, índices parciales, extensions, constraints avanzadas y tuning.

Prisma/TypeORM no son la abstracción principal del core.

## D-ARCH-333 — Migrations generadas y revisadas

Flujo:

```text
Drizzle schema
→ migration SQL
→ revisión humana
→ CI
→ staging
→ producción
```

`push` directo de schema no es procedimiento ordinario de producción.

## D-ARCH-334 — `BIGINT` físico y `bigint` en backend

Persistencia:

```text
amount_minor BIGINT
```

Backend:

```text
bigint
```

API:

```json
{
  "amount_minor": "39930000",
  "currency": "ARS"
}
```

El string decimal evita pérdida de precisión de `int64` en JavaScript.

## D-ARCH-335 — Rates en `NUMERIC`

IVA, porcentajes de Comisión y ratios exactos usan `NUMERIC` y aritmética decimal exacta. El resultado Money se redondea determinísticamente y se persiste en unidades menores.

## D-ARCH-336 — React + Vite SPA

ControlPyme Web es una SPA privada autenticada, servida estáticamente y consumiendo `/api/v1`. No necesita SSR/SEO ni Server Actions para la autoridad financiera.

## D-ARCH-337 — TanStack Router

Los filtros relevantes y drill-down son URLs tipadas/validadas.

## D-ARCH-338 — TanStack Query

Gestiona server state, invalidación y refetch. No se utiliza un store cliente como segunda copia oficial de Caja/CxC/Ventas.

## D-ARCH-339 — React Hook Form + Zod + TanStack Table

Formularios y tablas tienen tooling específico, manteniendo `Draft → Preview → Confirm`.

## D-ARCH-340 — Tailwind CSS + shadcn/ui editable

Se utilizan como base de implementación, no como diseño visual canónico. El diseño final puede modificarlos mientras respete BASE-08/09.

## D-ARCH-341 — OpenAPI machine-readable

Nest genera la especificación y CI genera/valida el cliente TypeScript. No se mantienen DTOs frontend/backend independientes manualmente.

## D-ARCH-342 — AWS como cloud principal

Se adopta AWS para mantener PostgreSQL, compute, queues, object storage, KMS, secrets, seguridad y observabilidad bajo una operación coherente.

No se promete cloud-agnosticism artificial. Los adapters se conservan donde existe valor arquitectónico real.

## D-ARCH-343 — ECS Fargate

Deployables:

```text
cpy-api
cpy-worker
cpy-scheduler
```

No se introduce Kubernetes.

## D-ARCH-344 — CloudFront + S3 privado + ALB

La SPA vive en S3 privado detrás de CloudFront; `/api/*` y rutas backend se enrutan al ALB. Para el navegador se busca un mismo origin, simplificando cookies, CSRF y CORS.

## D-ARCH-345 — Amazon SQS

- cola FIFO para procesamiento conversacional donde se requiera orden por `WhatsAppIdentity`;
- colas Standard para documents/AI, imports, notifications y maintenance;
- DLQ y reintentos controlados;
- la deduplicación SQS no sustituye Inbox/Idempotency de dominio.

## D-ARCH-346 — Scheduler propio ligero

`cpy-scheduler` consulta due work persistido y publica jobs idempotentes. PostgreSQL advisory lock/lease garantiza un scheduler lógico activo.

No existe un scheduler externo como fuente autoritativa de fechas funcionales.

## D-ARCH-347 — No Redis en MVP

Sessions, locks, idempotencia y scheduler se resuelven con PostgreSQL; jobs con SQS. Redis solo se añadirá ante necesidad demostrada.

## D-ARCH-348 — WorkOS AuthKit

IdP administrado para autenticación, invitaciones, MFA/passkeys y reauthentication.

## D-ARCH-349 — WorkOS Organization ↔ Workspace

El mapping de identidad puede ser 1:1, pero WorkOS autentica y ControlPyme autoriza. `Membership`, roles, capabilities, scopes y `authorization_version` permanecen en PostgreSQL.

## D-ARCH-350 — Sesión opaca ControlPyme

Tras autenticación externa se genera una sesión propia server-side:

```text
session_id
token_hash
user_id
workspace_id
external_session_id
auth_time
authorization_version
created_at
last_activity_at
expires_at
revoked_at
```

Cookie segura `HttpOnly`; no JWT financiero en `localStorage`.

## D-ARCH-351 — Amazon S3 para Documents

Buckets privados, versioning, SSE-KMS y keys inmutables/opacas.

## D-ARCH-352 — GuardDuty Malware Protection for S3

El archivo permanece en quarantine hasta scan satisfactorio. `PENDING`, `ERROR` o `INFECTED` no entran al pipeline ordinario.

## D-ARCH-353 — Amazon Textract como OCR primario

Textract implementa percepción/OCR; no es autoridad documental ni financiera. Un `Textract` result sigue siendo derivado/Evidence.

## D-ARCH-354 — OpenAI Responses API

`AIGateway` utiliza OpenAI Responses API con structured outputs estrictos. La salida solo alimenta Proposal/explicación autorizada.

## D-ARCH-355 — Modelo IA configurable por capability

No existe un model ID global hard-coded. Cada capability conserva modelo/version y pasa evals.

## D-ARCH-356 — Privacidad de requests IA

Se minimizan datos, se evita almacenamiento remoto innecesario (`store=false` cuando corresponda) y se evalúan opciones de retención reducida disponibles para producción.

## D-ARCH-357 — OpenAI Audio Transcriptions para STT

El modelo concreto se selecciona por evaluación; audio original y Transcript permanecen separados.

## D-ARCH-358 — AWS Secrets Manager + KMS

Secrets de WorkOS, Meta, OpenAI, DB e integraciones no viven en código ni tablas financieras.

## D-ARCH-359 — OpenTelemetry + ADOT + CloudWatch/X-Ray + Sentry

OpenTelemetry es la instrumentación estándar. AWS recibe logs/metrics/traces operacionales; Sentry cubre error tracking y releases. Audit financiero permanece separado.

## D-ARCH-360 — OpenTofu

IaC explícita, revisable y reproducible. Providers quedan lockeados.

## D-ARCH-361 — GitHub Actions + OIDC

CI/CD obtiene credenciales AWS de corta duración mediante OIDC. Los releases son artefactos inmutables y promocionables.

---

# 27. Bloque 11 — Testing y quality gates

## D-ARCH-362 — Baseline como especificación ejecutable

Cada regla/invariante financiera crítica debe señalar tests que impiden regresiones. Los issues de implementación referencian IDs de baseline y sus escenarios de aceptación.

## D-ARCH-363 — Seis capas de verificación

1. Domain;
2. Application;
3. Persistence;
4. Contract;
5. UI/E2E;
6. Operational.

No se delega toda la corrección a E2E.

## D-ARCH-364 — Vitest

Runner principal para TypeScript backend/frontend y suites puras.

## D-ARCH-365 — Domain sin framework cuando sea puro

Cálculos y políticas como Money, IVA, Comisión, estados y Forecast se prueban sin boot de Nest ni DB cuando no requieren infraestructura.

## D-ARCH-366 — Property-based testing con fast-check

Obligatorio para invariantes financieras críticas: parciales, límites de Allocation, Comisión acumulativa, transferencias, reversos, forecasting y anti-doble contabilización.

## D-ARCH-367 — Runs mínimos de propiedades

- PR: al menos 250 casos generados por propiedad crítica;
- nightly/release: al menos 2.000;
- seeds/paths de contraejemplos se conservan para reproducción.

## D-ARCH-368 — Clock inyectable

La lógica de negocio no depende directamente de la hora global del sistema. Se testean timezones, fechas financieras y vencimientos de forma determinista.

## D-ARCH-369 — Builders semánticos

Fixtures pequeñas y builders de dominio reemplazan dumps globales difíciles de razonar.

## D-ARCH-370 — Testcontainers + PostgreSQL real

Integration/concurrency/RLS se prueban sobre PostgreSQL 18 real. SQLite no representa nuestras garantías.

## D-ARCH-371 — DB CI desde migrations

Cada suite de persistencia puede levantar PostgreSQL, ejecutar todas las migrations y utilizar roles de runtime reales.

## D-ARCH-372 — Runtime DB role en tests

Las suites relevantes usan un usuario no-owner, no-superuser y sin `BYPASSRLS`.

## D-ARCH-373 — Suite adversarial RLS

Un actor de Workspace B no puede observar, buscar, contar, mutar, exportar ni inferir recursos de Workspace A aunque conozca sus UUIDs.

## D-ARCH-374 — Guard estructural tenant

CI detecta tablas tenant-owned sin `workspace_id`, FK tenant-safe o RLS cuando corresponda.

## D-ARCH-375 — Tests de cada Command material

Como mínimo:

- authorization;
- domain validation;
- transaction;
- audit;
- idempotency;
- result.

## D-ARCH-376 — Rollback tests

Se provocan fallos intermedios para demostrar que una transacción material no deja hechos parciales ni AuditEvents de éxito falsos.

## D-ARCH-377 — Idempotency tests

Se prueban retry secuencial, key/payload conflict y retry concurrente.

## D-ARCH-378 — Concurrency tests reales

Escenarios obligatorios incluyen:

- dos Cobros sobre mismo saldo;
- dos Allocations sobre misma fuente;
- Payments concurrentes;
- Proposal confirmada dos veces;
- mensajes WhatsApp simultáneos;
- scheduler duplicado;
- import duplicado;
- transferencia.

El estado final nunca viola límites financieros.

## D-ARCH-379 — Audit tests

Todo Command material demuestra actor, command/correlation, causalidad, rule version, before/after y mismo commit cuando sean obligatorios.

## D-ARCH-380 — Projection incremental + rebuild

Borrar y reconstruir una projection debe producir el mismo estado derivado.

## D-ARCH-381 — Financial golden scenarios

Existe una suite estable con los flujos esenciales:

- Sale;
- Invoice;
- Collection parcial;
- bank-movement-first;
- Expense;
- Payment;
- Transfer;
- Recurring;
- Writeoff;
- Chargeback/Reversal;
- Refund;
- PartnerWithdrawal;
- Tax payment;
- observed-balance mismatch;
- stale Preview.

## D-ARCH-382 — Contract testing OpenAPI

Requests, responses, Money, dates, errors, pagination y headers deben cumplir el contrato generado.

## D-ARCH-383 — Breaking API detection

Un breaking change de `/api/v1` bloquea merge salvo proceso explícito de versionado/compatibilidad.

## D-ARCH-384 — React Testing Library

Frontend prueba comportamientos observables y estados funcionales, no detalles de implementación.

## D-ARCH-385 — MSW

Simula la API en component tests con payloads compatibles con OpenAPI.

## D-ARCH-386 — Playwright

Suite E2E en navegador real.

## D-ARCH-387 — Estrategia multi-browser

- PR: Chromium para critical paths;
- release: Chromium, Firefox y WebKit para critical paths;
- responsive representativo.

## D-ARCH-388 — Visual regression después de diseño final

Screenshots protegen warnings, certezas, columnas y responsive; nunca sustituyen tests financieros.

## D-ARCH-389 — Workers probados fuera del transporte

Handler de aplicación y adapter SQS se prueban separadamente. Reentrega at-least-once debe ser idempotente.

## D-ARCH-390 — AWS smoke en staging

No se exige emulación completa de SQS en todos los PR. FIFO/DLQ/IAM/visibility se verifican contra AWS aislado.

## D-ARCH-391 — Adapters externos: fixtures + live smoke

Meta, OpenAI, Textract y WorkOS:

- PR: fixtures deterministas;
- staging/programado: llamadas reales con cuentas/datos sintéticos.

## D-ARCH-392 — Document fixtures

Incluyen PDF/imágenes válidas, MIME falso, truncamiento, hash repetido, documento duplicado, multipágina/unidades y errores de OCR. No se requiere malware real en repositorio.

## D-ARCH-393 — AI evals independientes

Cada capability tiene dataset, expected behavior, modelo/prompt/schema y acceptance policy.

## INV-TEST-AI-001

Toda Proposal aceptada como `READY_FOR_CONFIRMATION` cumple el schema estructurado. Una respuesta inválida del modelo nunca entra directamente al dominio.

## D-ARCH-394 — Thresholds IA versionados por capability

Cada capability productiva define:

- dataset;
- métricas críticas;
- thresholds;
- abstention permitida;
- false-confident máximo;
- baseline/candidate model.

Cambios de modelo/prompt/schema pasan evals.

## D-ARCH-395 — Matriz OWASP ASVS verificable

Automatización inicial:

- CodeQL;
- dependency scanning;
- secret scanning;
- Trivy;
- IaC validation;
- ZAP staging;
- suites propias auth/RLS/security.

La automatización no sustituye controles ASVS manuales donde correspondan.

## D-ARCH-396 — Migration tests fresh + upgrade

Se prueba desde DB vacía y desde schema release anterior. Migrations destructivas reciben revisión elevada.

## D-ARCH-397 — k6 para performance

Los tests de carga verifican los p95 definidos por NFR.

## D-ARCH-398 — Perfil de carga versionado

Antes de launch se crea `MVP-LOAD-PROFILE-v1`; el sistema debe cumplir NFR al menos a 2× del pico esperado aprobado.

## D-ARCH-399 — Restore como test

Restore drills ejecutan schema validation, integrity monitors, RLS smoke y lecturas de golden scenarios antes de considerarse exitosos.

## D-ARCH-400 — Architecture dependency tests

Reglas ESLint/dependency-cruiser o equivalente bloquean acceso de un módulo a internals/repositorios de otro.

## D-ARCH-401 — Coverage como guardrail

Umbrales iniciales:

| Área | Lines | Branches |
|---|---:|---:|
| Repository global | 80 % | 75 % |
| Domain financiero crítico | 90 % | 85 % |

No se persigue 100 % artificial.

## D-ARCH-402 — Snapshots limitados

No se aceptan snapshots masivos de objetos financieros como prueba principal. Se permiten para OpenAPI/visual/schemas pequeños.

## D-ARCH-403 — Flaky crítico bloquea release

Domain/DB/API no se “curan” con retries automáticos. Un E2E crítico que solo pasa al retry se considera flaky y debe resolverse.

## D-ARCH-404 — Requirements Coverage Map

Se mantiene un mapa versionado, por ejemplo `quality/requirements-map.yml`, que relaciona IDs de baseline con tests/reviews verificadores.

## D-ARCH-405 — Pull Request gate

Todo PR material debe pasar, según paths afectados:

- format/lint;
- TypeScript strict;
- architecture boundaries;
- unit/domain;
- property tests;
- PostgreSQL integration;
- concurrency/idempotency esenciales;
- RLS;
- API contracts;
- frontend component;
- Chromium critical E2E;
- migrations;
- coverage;
- SAST/secrets/dependencies.

## D-ARCH-406 — Release Candidate gate

Antes de producción:

- PR gates verdes;
- staging verde;
- multi-browser critical;
- golden scenarios;
- RLS adversarial;
- migrations;
- security critical;
- cero vulnerabilidades críticas no aceptadas;
- performance profile;
- integrity checks;
- backup/PITR health;
- AI evals si cambió IA;
- provider smoke o política de degradación validada.

Se promociona el mismo artefacto/digest aprobado.

## D-ARCH-407 — Nightly/scheduled suites

Nightly ejecuta propiedades amplias, concurrencia completa, browsers, seguridad adversarial, evals IA, projection rebuild e imports grandes. Performance/DAST/provider smokes tienen agenda propia.

## D-ARCH-408 — QA financiera humana

Cambios de semántica, cálculo, conciliación, corrección/reverso o UX material reciben aceptación humana además de automatización.

## D-ARCH-409 — Bug financiero = regression test

Todo bug material financiero o de aislamiento/seguridad genera un test de regresión permanente cuando sea automatizable.

---

# 28. Bloque 12 — Revisión integral y cierre

## 28.1. Resultado de coherencia

La revisión de CPY-BASE-13 contra CPY-BASE-01 a CPY-BASE-12 no detecta contradicciones funcionales críticas abiertas.

Se ratifica:

- un Workspace representa una Company en el MVP;
- la infraestructura puede ser multi-tenant sin introducir consolidación multicompañía;
- ControlPyme no es contabilidad de partida doble;
- una moneda base permanece como regla funcional aunque `currency` se persista;
- Collection/Payment y CashMovement permanecen separados de Sale/Expense;
- RecurringOccurrence nunca materializa Expense por tiempo;
- Refund, MonetaryReversal y EconomicAdjustment conservan semánticas distintas;
- IA nunca gana autoridad por confianza;
- Draft/Preview/Confirm y `Caja: sin cambio` se conservan;
- auditoría financiera y observabilidad técnica permanecen separadas.

## D-ARCH-410 — Evidence material mediante links tipados con FK

Refina `D-ARCH-090`.

Las asociaciones materialmente relevantes se implementan en tablas tipadas y tenant-safe propiedad del módulo, por ejemplo:

```text
sales.sale_evidence_links
expenses.expense_evidence_links
treasury.collection_evidence_links
treasury.payment_evidence_links
treasury.cash_movement_evidence_links
documents.invoice_evidence_links
reconciliation.reconciliation_evidence_links
```

Campos conceptuales:

```text
workspace_id
subject_id
evidence_id
purpose
field_path?
created_at
```

`AuditEvent` puede mantener referencias lógicas transversales cuando sea necesario para contextualización.

## D-ARCH-411 — `TenantDbContext` obligatorio

Todo acceso ordinario tenant-scoped a PostgreSQL se ejecuta dentro de contexto transaccional:

```text
BEGIN
SET LOCAL app.workspace_id = ...
SET LOCAL app.actor_id = ...  // cuando resulte útil
...
COMMIT / ROLLBACK
```

Las Queries pueden utilizar transacción `READ ONLY`.

No se ejecutan queries tenant-owned directas desde el pool fuera de este contexto.

### INV-SEC-031
Una conexión reutilizada por el pool no hereda workspace de una operación previa.

### INV-SEC-032
Todo acceso ordinario tenant-owned utiliza `TenantDbContext`.

### INV-SEC-033
El workspace del contexto procede de `ActorContext`/job persistido autorizado, nunca de un parámetro HTTP sin validar.

## D-ARCH-412 — RPO por clase de activo y escenario

| Activo | Objetivo |
|---|---:|
| PostgreSQL / verdad financiera | RPO ≤ 5 min |
| Metadata Document/Evidence en PostgreSQL | RPO ≤ 5 min |
| Blobs dentro del failure domain ordinario | durabilidad/versioning del servicio |
| Blobs ante pérdida completa de región | RPO DR ≤ 15 min |
| Servicio global | RTO ≤ 4 h |

Esta decisión reemplaza la formulación blanket anterior.

### INV-DR-002-R1

La verdad financiera y metadata autoritativa tienen RPO objetivo ≤5 minutos. Los bytes documentales ante pérdida completa de región tienen RPO objetivo ≤15 minutos.

Un Document cuyo blob no esté disponible tras DR genera `DOCUMENT_BLOB_MISSING`; nunca se elimina silenciosamente el hecho financiero asociado.

## D-ARCH-413 — Región AWS como parámetro de deployment sujeto a gate

Antes de producción se selecciona una región que cumpla:

- residencia de datos aceptada;
- latencia para usuarios;
- disponibilidad de RDS/ECS/S3/KMS/SQS;
- malware protection;
- OCR elegido;
- observabilidad;
- DR.

Cambiar región o mover OCR a otra región sin revisión no es una decisión implícita.

## D-ARCH-414 — Mapa de schemas final

```text
organization.*
access.*
parties.*

sales.*
expenses.*
treasury.*
documents.*
reconciliation.*
commissions.*
tax.*

ai.*
imports.*
audit.*

system.*
channels.*
projections.*
```

`system.*` contiene infraestructura persistida común como idempotency, outbox y scheduler/job state.

`channels.*` contiene WhatsApp Inbox/Interaction/Outbox y handoffs. `WhatsAppIdentity` permanece en `access.*`.

## D-ARCH-415 — Política de versiones tecnológicas

La baseline fija familias/majors arquitectónicas. Patches/minors aprobados se registran mediante:

- lockfiles;
- image digests;
- provider locks;
- release manifest.

Major upgrade requiere ADR y gates. Si modifica autoridad, semántica, consistencia, contratos o persistencia requiere revisión de BASE-13.

## D-ARCH-416 — ADR vs revisión de baseline

| Cambio | Tratamiento |
|---|---|
| Patch/minor compatible | PR + gates |
| Librería interna sin cambio semántico | ADR cuando sea relevante |
| Sustituir proveedor preservando garantías | ADR |
| Cambiar transacciones/consistencia | revisión BASE-13 |
| Cambiar regla financiera | revisión baseline funcional |
| Autonomía financiera IA | revisión BASE-11 + BASE-13 |
| Cambiar autoridad de CashMovement | revisión BASE-02/03/13 |
| Eliminar confirmación material | revisión funcional |
| Multimoneda real | nueva/revisada baseline funcional |
| Contabilidad general | nueva/revisada baseline funcional |
| Microservicios/event sourcing | revisión BASE-13 |

## D-ARCH-417 — Clasificación final de autoridad

| Concepto | Persistido | Autoridad |
|---|:---:|---|
| Workspace/Company | Sí | Configuración |
| Party/roles | Sí | Identidad económica |
| Sale | Sí | Hecho económico |
| Expense | Sí | Hecho económico |
| RecurringExpense | Sí | Regla planificada |
| RecurringOccurrence | Sí | Hecho de planificación |
| Document | Sí | Recepción documental |
| StoredBlob | Sí | Identidad física |
| Evidence | Sí | Procedencia |
| Invoice | Sí | Hecho documental estructurado |
| Collection | Sí | Liquidación entrante |
| Payment | Sí | Liquidación saliente |
| CashMovement | Sí | Realidad monetaria |
| AccountTransfer | Sí | Hecho monetario compuesto |
| PartnerWithdrawal | Sí | Hecho económico/monetario específico |
| Refund | Sí | Hecho monetario |
| MonetaryReversal | Sí | Hecho monetario correctivo |
| Allocation | Sí | Relación material |
| Reconciliation | Sí | Decisión de relación |
| SalesCommission | Sí | Obligación generada |
| TaxObligation | Sí | Obligación confirmada |
| AIProposal/Version | Sí | Propuesta; no autoridad financiera |
| AuditEvent | Sí | Historia/auditoría |
| Receivable | Derivada | No |
| Payable | Derivada | No |
| Customer/Supplier credit balance | Derivada | No |
| Account balance | Derivada | No |
| estados Sale/Expense | Derivados | No |
| TaxEstimate | Derivada | No |
| Caja actual/libre/comprometida | Derivadas | No |
| Forecast | Derivada | No |
| ReviewItem | Derivada | No |
| Dashboard KPI | Derivado | No |

### INV-ARCH-017

Un módulo puede utilizar Shared Kernel, sus internals y contratos públicos autorizados. No puede utilizar repositories internos, entidades de persistencia privadas ni tablas de otro módulo directamente.

---

# 29. Diagramas finales

## 29.1. Arquitectura lógica

```text
                              Shared Kernel
                                   │
                   ┌───────────────┼────────────────┐
                   ▼               ▼                ▼
             Organization        Access           Parties
                   │                                │
                   └──────────────┬─────────────────┘
                                  │
                   ┌──────────────┼───────────────┐
                   ▼              ▼               ▼
                 Sales         Expenses        Documents
                   │              │               │
                   └──────────┬───┴───────┬───────┘
                              ▼           ▼
                       Reconciliation   Treasury
                              │           │
                              ├───────────┤
                              ▼           ▼
                        Commissions      Tax

               Planning / Review = projections/read concerns

AI / Imports / Channels
        │
        ▼
Application contracts
        │
        ▼
Domain

Audit recibe hechos/decisiones materiales dentro de sus commits.
```

## 29.2. Cobro nuevo e imputado

```text
Web / WhatsApp confirmación
          │
          ▼
Application API
          │
          ▼
Authentication
          │
          ▼
ActorContext + Authorization
          │
          ▼
Idempotency claim
          │
          ▼
TenantDbContext
          │
          ▼
locks + Domain validation
          │
          ▼
┌───────────────────────────────────┐
│ PostgreSQL transaction            │
│                                   │
│ Collection                        │
│ CashMovement                      │
│ CollectionSaleAllocation(s)       │
│ SalesCommission(s)                │
│ AuditEvent(s)                     │
│ Outbox                            │
│ Idempotency result                │
└────────────────┬──────────────────┘
                 │
               COMMIT
                 │
        ┌────────┴────────┐
        ▼                 ▼
  respuesta éxito     async consequences
```

## 29.3. Movimiento bancario primero

```text
Import/Bank source
       │
       ▼
ImportItem
       │
       ▼
CashMovement UNCLASSIFIED
       │
       ▼
Caja ya cambia
       │
       ▼
matching / Review
       │
       ▼
Collection / Payment
       │
       ▼
Allocation
       │
       └── NO nuevo CashMovement
```

## 29.4. Document + IA

```text
Web / WhatsApp
      │
      ▼
private S3 quarantine
      │
      ├── SHA-256
      └── immutable blob
      │
      ▼
Document + StoredBlob + Evidence
      │
      ▼
malware scan
      │
      ▼
DocumentUnit(s)
      │
      ▼
OCR / STT
      │
      ▼
derived Evidence
      │
      ▼
AIGateway / capability
      │
      ▼
strict structured output
      │
      ▼
AIProposalVersion
      │
      ▼
Domain Preview
      │
      ▼
human confirmation
      │
      ▼
Application Command
```

## 29.5. Deployment

```text
                              Internet
                                 │
                                 ▼
                        CloudFront + WAF
                       ┌─────────┴─────────┐
                       │                   │
                       ▼                   ▼
                 S3 React SPA             ALB
                                           │
                                           ▼
                                      ECS Fargate
                                     cpy-api × N
                                           │
                    ┌──────────────────────┼─────────────────────┐
                    │                      │                     │
                    ▼                      ▼                     ▼
             RDS PostgreSQL              SQS                  S3 Docs
              Multi-AZ/RLS                │                Versioning/KMS
                    │                      ▼                     │
                    │                 ECS Workers               ▼
                    │             ┌──────┼──────┐          Malware scan
                    │             ▼      ▼      ▼
                    │          Textract OpenAI Meta
                    │
                    ▼
             primary authority

ECS scheduler → PostgreSQL lease → SQS

WorkOS → ControlPyme session → ActorContext

Apps → OpenTelemetry → ADOT → CloudWatch/X-Ray
                             └→ Sentry

RDS PITR/backups ───────────────┐
                                ├→ DR restore → integrity verification
S3 cross-region replication ────┘
```

---

# 30. Riesgos aceptados del MVP

| Riesgo | Mitigación | Trigger de revisión |
|---|---|---|
| PostgreSQL como centro | Multi-AZ, PITR, DR | saturación/escala demostrada |
| Monolito crezca | boundaries + architecture tests | necesidad real de escala/deploy independiente |
| AWS lock-in | IaC + adapters donde aportan valor | coste/compliance/provider |
| WorkOS dependency | User/Membership propios | auth/compliance/coste |
| OpenAI dependency | AIGateway + schemas + fallback | calidad/coste/privacidad |
| Textract dependency | OCR port + original preservado | calidad/región/coste |
| Región activa única | Multi-AZ + DR | SLA requiera active-active |
| RPO documental regional 15 min | replication/versioning + integrity | requisito contractual menor |
| IA no determinista | no authority + confirm + evals | autonomía futura |
| RLS complejo | TenantDbContext + tests | cambio de arquitectura DB |
| Lock contention | orden canónico + métricas + retry | carga real |
| Projection staleness | watermark + read-your-writes | SLO incumplido |

---

# 31. Parámetros que no bloquean el cierre

Se fijan durante provisioning/calibración sin reabrir arquitectura mientras respeten constraints:

- región AWS concreta;
- región secundaria DR;
- modelo OpenAI por capability;
- thresholds IA;
- file-size limits;
- rate limits;
- worker concurrency;
- DB instance class;
- ECS task sizing;
- sampling de observabilidad;
- años legales de retención por jurisdicción.

---

# 32. Arquitectura que deliberadamente no forma parte del MVP

No se incorporan por defecto:

- microservices;
- event sourcing;
- Kafka;
- Redis;
- Kubernetes;
- Elasticsearch/OpenSearch;
- vector DB;
- GraphQL como API principal;
- gRPC hacia frontend;
- generic workflow engine;
- agent framework con autonomía financiera;
- multi-region active-active;
- contabilidad general;
- multimoneda real;
- multicompañía consolidada.

Su introducción requiere necesidad demostrada y, cuando cambie garantías estructurales, revisión formal de baseline.

---

# 33. Estado final de CPY-BASE-13

**Estado:** Cerrado para baseline inicial.  
**Versión:** 0.1  
**Fecha:** 2026-09-02.

Resultado de la revisión:

- contradicciones funcionales críticas abiertas: **0**;
- `CONFLICT-ARCH-001` sobre RPO: **resuelto por `D-ARCH-412`**;
- integridad material de Evidence: **resuelta por `D-ARCH-410`**;
- aislamiento tenant con connection pooling: **resuelto por `D-ARCH-411`**;
- schemas técnicos finales: **cerrados por `D-ARCH-414`**;
- política de evolución tecnológica: **cerrada por `D-ARCH-415/416`**;
- clasificación fuente/proyección: **cerrada por `D-ARCH-417`**.

Este documento constituye la arquitectura técnica canónica de la baseline inicial y debe ser utilizado como fuente para CPY-BASE-14, ADRs, épicas, issues, criterios de aceptación, diseño de repositorio e implementación.

---

# 34. Próxima etapa

La siguiente etapa es:

**CPY-BASE-14 — Roadmap, GitHub backlog y plan de implementación.**

Debe convertir CPY-BASE-01 a CPY-BASE-13 en:

1. épicas;
2. issues implementables;
3. dependencias;
4. milestones;
5. criterios de aceptación;
6. orden de ejecución;
7. estrategia de integración con Claude Design;
8. plan para Cursor/agentes de implementación;
9. gates de calidad por issue/epic;
10. ruta hasta ControlPyme AI Product & Architecture Baseline v1.0.
