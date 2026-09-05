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

### D-ARCH-011 — Autorización y validación de domi