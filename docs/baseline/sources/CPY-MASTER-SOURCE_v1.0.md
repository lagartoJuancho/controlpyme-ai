# ControlPyme AI — Fuente Canónica Consolidada

**Documento:** `CPY-MASTER-SOURCE_v1.0`
**Estado:** `CANONICAL · APPROVED FOR IMPLEMENTATION PLANNING`
**Master consolidation date:** 2026-09-20
**Supersede:** `CPY-MASTER-SOURCE v0.1 · SUPERSEDED BY v1.0`

La supersesión afecta **únicamente al documento agregador**. No renumera ni degrada las fuentes individuales: `CPY-BASE-01…13` siguen en v0.1, `CPY-BASE-14` en v0.2, y los IDs normativos previos conservan su significado. La historia documental no se borra: el manifiesto de integridad de la Parte VII registra los hashes de origen.

**Fechas.** Cada fuente conserva su *source document date* original; la única fecha nueva es la *master consolidation date* de este documento. La consolidación previa (v0.1) fue el 2026-09-16.

---

## 1 · Fuentes canónicas incorporadas

### Product & Architecture — Nivel 1

| ID | Versión | Contenido | Estado |
|---|---:|---|---|
| CPY-BASE-01 | 0.1 | Alcance, límites, actores y definición funcional | vigente |
| CPY-BASE-02 | 0.1 | Modelo conceptual y lenguaje de dominio | vigente |
| CPY-BASE-03 | 0.1 | Reglas financieras | vigente |
| CPY-BASE-04 | 0.1 | Estados y transiciones | vigente |
| CPY-BASE-05 | 0.1 | Flujos end-to-end | vigente |
| CPY-BASE-06 | 0.1 | Excepciones y casos conflictivos | vigente |
| CPY-BASE-07 | 0.1 | Caja, conciliación y forecast | vigente |
| CPY-BASE-08 | 0.1 | Arquitectura de información y navegación | vigente |
| CPY-BASE-09 | 0.1 | Especificación de pantallas e interacciones Web | vigente |
| CPY-BASE-10 | 0.1 | WhatsApp | vigente |
| CPY-BASE-11 | 0.1 | IA y políticas de confianza | vigente |
| CPY-BASE-12 | 0.1 | Auditoría, documentos y evidencia | vigente |
| CPY-BASE-13 | 0.1 | Requisitos no funcionales y arquitectura técnica | vigente |
| CPY-BASE-14 | **0.2** | Roadmap, GitHub backlog y plan de implementación | vigente · `v0.2 supersedes v0.1` |

### Design

| Artefacto | Versión | Estado |
|---|---|---|
| CPY-DESIGN-BASELINE | 1.0 | `APPROVED · FROZEN FOR IMPLEMENTATION HANDOFF` |
| CPY-DESIGN-TRACEABILITY | 1.0 | machine-readable del mapping |
| Screen Coverage Matrix | v2 | `A 52 · B 0 · C 0 · FROZEN` |
| Design System | v1.5 | `FROZEN FOR IMPLEMENTATION HANDOFF` · 73 componentes |
| B1 · Commands materiales | — | `FROZEN` |
| B2 · Documentos | — | `FROZEN` |
| B3 · Configuración sensible | — | `FROZEN` |
| B4 · Variantes de lectura | — | `FROZEN` |

### Superseded design source

`CPY-DESIGN-BASELINE v0.1` — **`SUPERSEDED BY v1.0`**. No se usa como fuente vigente; permanece disponible sólo para historia y trazabilidad. Su contenido gobernaba estas catorce etapas:

- `CPY-DESIGN-01 — Inventario de pantallas y arquitectura UX v0.1`
- `CPY-DESIGN-02 — Shell y navegación global v0.1`
- `CPY-DESIGN-03 — Dashboard v0.1`
- `CPY-DESIGN-04 — Patrones de listados v0.1`
- `CPY-DESIGN-05 — Patrón de detalle financiero v0.1`
- `CPY-DESIGN-06 — Revisión v0.1`
- `CPY-DESIGN-07 — Caja v0.1`
- `CPY-DESIGN-08 — Forecast v0.1`
- `CPY-DESIGN-09 — Documentos, Evidence y Auditoría v0.1`
- `CPY-DESIGN-10 — Configuración v0.1`
- `CPY-DESIGN-11 — WhatsApp ↔ Web v0.1`
- `CPY-DESIGN-12 — IA y políticas UX de confianza v0.1`
- `CPY-DESIGN-13 — Flujos de creación y formularios materiales v0.1`
- `CPY-DESIGN-14 — UI Foundation & Claude Design Handoff v0.1`

---

## 2 · Precedencia canónica

| Nivel | Fuente | Autoridad sobre |
|---|---|---|
| **1** | `CPY-BASE-01…14` | Dominio, reglas financieras, ownership, estados, permisos, Commands, source of truth, idempotencia, auditoría, arquitectura, seguridad, roadmap |
| **2** | `CPY-DESIGN-BASELINE v1.0` | Representación UX/UI aprobada, surface mapping, contratos de interacción visual, responsive, accesibilidad, uso del Design System. **No puede redefinir el Nivel 1** |
| **3** | `Design System v1.5` | Foundations, tokens, componentes, variants, states, comportamiento visual |
| **4** | `CPY-DESIGN-TRACEABILITY v1.0` | Representación machine-readable del mapping. No es fuente de semántica nueva: si contradice el texto normativo, **se corrige el YAML** |
| **5** | Prototipos B1–B4, HTML y fixtures | Referencia visual y regresión. **Los datos ficticios no son reglas** |

Ante contradicción real entre Nivel 2 y Nivel 1 prevalece el Nivel 1 hasta que se registre una decisión de cambio explícita, y el conflicto se declara en la Parte VIII.

---

## 3 · Principios globales no negociables

Invariantes que ninguna implementación puede romper:

- `evento económico ≠ documento ≠ movimiento de dinero`;
- `IA propone → dominio valida → reglas deterministas ejecutan → operación auditada`;
- una sola verdad financiera operacional;
- no optimistic financial truth;
- `Confirmado ≠ Estimado ≠ Propuesto`;
- tenant isolation y contexto de tenant obligatorio en toda operación;
- fail-closed ante duda de autorización;
- idempotencia en toda mutación material;
- historia **y** estado vigente: ambos se conservan;
- correcciones no destructivas: ajuste, reverso o supersesión, nunca sobrescritura silenciosa;
- `Evidence ≠ Document ≠ hecho financiero`;
- `Audit ≠ logs técnicos`;
- Web, WhatsApp e Imports son **adapters**, no fuentes de verdad;
- las projections no son autoridad;
- la UI no contiene lógica financiera propia;
- la confianza de la IA no es autoridad;
- los negativos nunca se ocultan;
- `dirección monetaria ≠ severidad`.

---

## 4 · Estado ejecutivo actual

| Dimensión | Estado |
|---|---|
| Product & Architecture | `CPY-BASE-01…14 · CLOSED FOR CURRENT BASELINE` |
| Roadmap | `CPY-BASE-14 v0.2 · CURRENT` |
| Design | `CPY-DESIGN-BASELINE v1.0 · APPROVED` |
| Coverage | `A 52 · B 0 · C 0 · FROZEN` |
| Contratos SCR | `80 / 80` |
| Contextos non-route | `11` |
| Contrato de diseño adicional | `NEW-UX-AUD-001` (derivado de CPY-BASE-12, cubierto por la superficie #52, no es un `SCR-*`) |
| Design System | `v1.5 · FROZEN FOR IMPLEMENTATION HANDOFF` |
| Componentes DS activos | `73` |
| Bloques de diseño | B1 `FROZEN` · B2 `FROZEN` · B3 `FROZEN` · B4 `FROZEN` |

---

## 5 · Open gaps actuales

La baseline está cerrada; lo que sigue es **deuda explícita posterior**, no ambigüedad de diseño.

| Gap | Descripción | Clasificación |
|---|---|---|
| **G-1** | Reemplazo con varias estimaciones fiscales por período | domain/product · **implementation-blocking** |
| **G-2** | Identidad estable del concepto fiscal / período para replacement y anti-double-count | domain/data-model · **implementation-blocking** |
| **G-3** | Corrección de una TaxObligation confirmada | domain/Command · **implementation-blocking** |
| **G-4** | Security/export policy pendiente | security |
| **G-5** | Export retention/TTL técnico pendiente | technical/storage |
| **G-6** | Export performance/volume policy pendiente | performance |
| **G-7** | AuditEvent storage contract pendiente | storage/contract |

G-1, G-2 y G-3 bloquean **sólo los issues fiscales afectados**, no el conjunto del roadmap. Cerrados en B4: **G-8** (relaciones N:M de Invoice y liquidación relacionada) y **G-9** (retención del Audit material). No existen otros gaps OPEN.

### Gaps históricos de la Design Baseline v0.1

| Gap v0.1 | Estado | Cerrado por |
|---|---|---|
| Auditoría global ausente del inventario de superficies | `CLOSED` | `NEW-UX-AUD-001`, incorporada como superficie #52 y completada en B4 |
| Editar una regla recurrente con ocurrencias futuras persistidas | `CLOSED BY B1` | Contrato de Recurrentes con regla versionable: la edición crea una `RuleVersion` efectiva sólo hacia el futuro; lo materializado conserva la versión que lo gobernó |

---

## 6 · Deferred design

| Candidato | Estado |
|---|---|
| `temporal-series-diff` | `DEFERRED · NON-BLOCKING DESIGN CANDIDATE` — no es gap abierto, ni componente activo, ni requisito MVP, ni blocker |
| `replacement-reference` | `REJECTED` — la relación Estimate→Obligation se representa con los patrones de Relation existentes. No debe reaparecer como componente activo |

---

## 7 · Manifest machine-readable

```yaml
master:
  id: CPY-MASTER-SOURCE
  version: "1.0"
  status: CANONICAL
  supersedes: "0.1"
  consolidation_date: "2026-09-20"

product_baseline:
  current:
    - CPY-BASE-01@0.1
    - CPY-BASE-02@0.1
    - CPY-BASE-03@0.1
    - CPY-BASE-04@0.1
    - CPY-BASE-05@0.1
    - CPY-BASE-06@0.1
    - CPY-BASE-07@0.1
    - CPY-BASE-08@0.1
    - CPY-BASE-09@0.1
    - CPY-BASE-10@0.1
    - CPY-BASE-11@0.1
    - CPY-BASE-12@0.1
    - CPY-BASE-13@0.1
    - CPY-BASE-14@0.2

design:
  baseline: CPY-DESIGN-BASELINE@1.0
  baseline_superseded: CPY-DESIGN-BASELINE@0.1
  traceability: CPY-DESIGN-TRACEABILITY@1.0
  design_system: "1.5"
  design_system_components: 73
  blocks_frozen:
    - B1
    - B2
    - B3
    - B4
  coverage:
    surfaces: 52
    scr: 80
    non_route_contexts: 11
    additional_design_contracts:
      - NEW-UX-AUD-001
    A: 52
    B: 0
    C: 0

open_gaps:
  implementation_blocking:
    - G-1
    - G-2
    - G-3
  non_blocking_or_scoped:
    - G-4
    - G-5
    - G-6
    - G-7
  closed:
    - G-8
    - G-9

deferred:
  - temporal-series-diff
rejected:
  - replacement-reference
```

---

# PARTE I — PRODUCT & ARCHITECTURE BASELINE


---

## FUENTE CPY-BASE-01 v0.1

**Archivo original:** `01_alcance_limites_actores_definicion_funcional_v0.1.md`

<!-- BEGIN CPY-BASE-01 v0.1 -->

# ControlPyme AI — Alcance, límites, actores y definición funcional

**Documento:** CPY-BASE-01  
**Versión:** 0.1  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-08-31

## 1. Propósito

ControlPyme AI es un sistema de gestión financiera operativa para pequeñas empresas cuyo objetivo principal es mantener un control estricto, actualizado y explicable de la caja.

La pregunta principal del producto es:

> ¿Cuánto dinero tiene realmente la empresa, cuánto está comprometido, cuánto está libre y por qué?

Debe permitir conocer ventas, facturación, cobros, gastos, pagos, impuestos, comisiones, retiros de socios, saldos por cuenta y previsión de caja.

## 2. Principio funcional central

**Hecho económico ≠ documento ≠ movimiento de dinero.**

Ejemplo de ingresos:

`Venta → Factura → Cobro`

- La venta aumenta lo vendido y el derecho económico a cobrar.
- La factura documenta total o parcialmente ese hecho económico.
- El cobro reduce lo pendiente y produce movimiento real de caja.

Ejemplo de egresos:

`Gasto / obligación → Factura o comprobante → Pago`

- El gasto representa la obligación económica.
- El documento la respalda.
- El pago reduce la obligación y produce movimiento real de caja.

## 3. Alcance funcional del MVP

El MVP debe cubrir como mínimo:

- ventas y cuentas por cobrar;
- facturas comerciales emitidas y recibidas como documentos externos;
- cobros totales y parciales;
- gastos y cuentas por pagar;
- gastos recurrentes conocidos;
- pagos totales y parciales;
- comisiones de vendedores;
- estimaciones y obligaciones fiscales iniciales, comenzando por IVA;
- retiros de socios;
- múltiples cuentas financieras;
- movimientos reales de caja;
- conciliación;
- forecast;
- dashboard financiero;
- web administrativa;
- WhatsApp como canal de captura y consulta;
- asistencia de IA con confirmación y trazabilidad;
- auditoría.

## 4. Límites explícitos del MVP

ControlPyme no será inicialmente:

- ERP general;
- CRM completo;
- sistema de inventario;
- sistema de RR. HH.;
- sistema de nóminas;
- software contable de partida doble;
- software de declaración fiscal;
- emisor de facturas fiscales;
- banco o procesador de pagos;
- gestor documental genérico;
- plataforma BI genérica;
- plataforma multicompañía consolidada;
- sistema multimoneda contable completo.

## 5. Decisiones de alcance

### D-SCOPE-001 — Control de caja como objetivo principal

**Decisión:** todos los módulos del producto deben contribuir a explicar caja actual, compromisos o caja futura.

### D-SCOPE-002 — Una empresa por workspace en el MVP

**Decisión:** cada espacio de trabajo representa una empresa.

### D-SCOPE-003 — Una moneda base por empresa

**Decisión:** el MVP opera sobre una moneda principal. La multimoneda avanzada queda fuera de alcance inicial.

### D-SCOPE-004 — Controlar facturación, no emitirla

**Decisión:** las facturas son producidas externamente y cargadas en ControlPyme.

### D-SCOPE-005 — Caja solo cambia por dinero real

**Decisión:** una venta o factura nunca cambia por sí sola la caja. Solo un movimiento monetario confirmado puede hacerlo.

### D-SCOPE-006 — Gastos recurrentes dentro del MVP

**Decisión:** deben alimentar obligaciones conocidas y forecast, distinguiendo importe esperado de importe definitivo.

### D-SCOPE-007 — Comisión fija por vendedor

**Decisión:** cada vendedor tiene un porcentaje configurable. La comisión se gana al cobrarse la venta y se calcula sobre neto sin IVA.

### D-SCOPE-008 — IVA como primer impuesto

**Decisión:** el MVP contempla IVA y debe distinguir estimaciones fiscales de obligaciones confirmadas.

### D-SCOPE-009 — Retiros de socios separados de gastos

**Decisión:** los retiros reducen caja pero no forman parte del gasto operativo.

### D-SCOPE-010 — Conciliación como núcleo

**Decisión:** relacionar ventas, facturas, cobros, gastos, pagos, transferencias, comisiones, impuestos y documentos es una capacidad central.

### D-SCOPE-011 — IA asistiva, no autoridad financiera

**Decisión:** la IA interpreta, extrae, clasifica y propone; el dominio valida y las reglas deterministas ejecutan.

### D-SCOPE-012 — Web como interfaz administrativa principal

**Decisión:** dashboard, revisión, conciliación y configuración viven principalmente en web.

### D-SCOPE-013 — WhatsApp como interfaz rápida

**Decisión:** WhatsApp sirve para captura y consulta, respetando los mismos permisos y reglas que la web.

### D-SCOPE-014 — Confirmación de interpretación libre

**Decisión:** cuando la IA interpreta lenguaje libre para crear un hecho financiero relevante, debe presentar la estructura entendida antes de incorporarla a la verdad financiera, salvo políticas de confianza que se definan posteriormente.

### D-SCOPE-015 — Roles predefinidos inicialmente

**Decisión:** el MVP tendrá roles funcionales predefinidos; un constructor genérico de permisos queda fuera inicialmente.

### D-SCOPE-016 — Integración bancaria automática no bloquea el MVP

**Decisión:** importación y conciliación de movimientos sí son núcleo; conectividad bancaria en tiempo real puede incorporarse después.

## 6. Actores

### Administrador

Puede gestionar operaciones, conciliaciones, cuentas, comisiones, impuestos, configuración y usuarios, y visualizar la situación financiera completa.

### Operador administrativo

Puede cargar y revisar facturas, gastos, cobros, pagos, documentos y conciliaciones operativas, sin acceso necesario a toda la configuración sensible.

### Vendedor

Puede informar ventas, consultar sus ventas, cobros y comisiones, y aportar documentación relacionada. No debe acceder a información financiera global ni modificar caja o configuración sin autorización.

### Socio / propietario

Principalmente consumidor de dashboard, caja, forecast, ventas, gastos, impuestos, comisiones y retiros. Puede coincidir con el administrador.

## 7. Capacidades del dashboard

Debe responder rápidamente:

### Caja

- saldo por cuenta;
- caja total;
- caja comprometida;
- caja libre estimada.

### Ventas

- vendido;
- facturado;
- pendiente de facturar;
- cobrado;
- pendiente de cobrar;
- vencido.

### Gastos

- gasto del período;
- categorías;
- cuentas por pagar;
- próximos pagos.

### Impuestos

- estimaciones;
- obligaciones confirmadas;
- próximos pagos.

### Comisiones

- generadas;
- pagadas;
- pendientes;
- detalle por vendedor.

### Socios

- retiros del período.

### Forecast

- cobros esperados;
- pagos esperados;
- caja proyectada.

## 8. Niveles funcionales de certeza

ControlPyme debe distinguir siempre:

### Hecho confirmado

Forma parte de la situación financiera oficial.

### Estimación

Se utiliza para previsión pero no representa una obligación definitivamente confirmada.

### Propuesta

Resultado todavía pendiente de validación, por ejemplo una extracción de IA o una conciliación sugerida.

**D-SCOPE-017:** estos tres niveles no deben mezclarse visualmente ni en los cálculos sin indicar su naturaleza.

## 9. Criterios de éxito del MVP

El MVP debe poder responder de forma trazable:

1. cuánto dinero existe hoy;
2. en qué cuentas está;
3. cuánto está comprometido;
4. cuánto se vendió;
5. cuánto se facturó;
6. cuánto se cobró y cuánto falta cobrar;
7. cuánto falta pagar y cuándo;
8. cuánto reservar aproximadamente para impuestos y comisiones;
9. cuál es la caja proyectada;
10. por qué cada cifra tiene ese valor.

## 10. Regla de trazabilidad

Cualquier cifra financiera importante debe poder explicarse a partir de operaciones identificables y su historial. Las correcciones no deben borrar silenciosamente información material.

<!-- END CPY-BASE-01 v0.1 -->


---

## FUENTE CPY-BASE-02 v0.1

**Archivo original:** `02_modelo_conceptual_lenguaje_dominio_v0.1.md`

<!-- BEGIN CPY-BASE-02 v0.1 -->

# ControlPyme AI — Modelo conceptual y lenguaje de dominio

**Documento:** CPY-BASE-02  
**Versión:** 0.1  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-08-31  
**Dependencia:** CPY-BASE-01

## 1. Objetivo

Definir el lenguaje del producto y la separación conceptual entre hechos económicos, documentos, obligaciones, liquidaciones y movimientos de dinero, sin definir todavía tablas, APIs, servicios ni arquitectura técnica.

El objetivo principal es impedir ambigüedades que puedan producir doble contabilización, estados inconsistentes o decisiones de implementación contradictorias.

---

## 2. Principios del modelo conceptual

### D-DOM-001 — Separar hecho económico, documento y dinero

Una operación comercial, el documento que la respalda y el movimiento monetario asociado son conceptos distintos.

Ingresos:

`Venta → Facturación → Cobro → Movimiento de caja`

Egresos:

`Gasto / obligación → Factura o comprobante → Pago → Movimiento de caja`

Ninguna relación de esta cadena implica automáticamente que las demás etapas hayan ocurrido.

### D-DOM-002 — Una realidad monetaria se representa una sola vez

Un movimiento real de dinero no puede duplicarse porque haya sido informado por varios canales.

Ejemplo: si un cobro fue registrado manualmente y después aparece en un extracto bancario, el extracto debe confirmar o conciliar el mismo movimiento, no crear una segunda entrada de caja.

### D-DOM-003 — Los estados financieros derivados no se editan manualmente

Conceptos como “pendiente de cobrar”, “parcialmente pagado” o “saldo de una cuenta” se derivan de hechos y asignaciones confirmadas. El usuario no debe poder forzar esos estados como valores independientes.

### D-DOM-004 — La preverdad se representa como propuesta

Cuando la IA o un usuario todavía no ha confirmado un hecho, se trata como propuesta o borrador operativo, no como verdad financiera.

### D-DOM-005 — Las relaciones parciales requieren importes explícitos

Toda relación que pueda ser parcial debe poder expresar cuánto importe queda aplicado entre los elementos relacionados.

Esto es necesario para:

- varias facturas por venta;
- una factura parcial;
- varios cobros;
- un cobro que cancela varias facturas;
- pagos parciales;
- un pago que cancela varias obligaciones.

---

## 3. Clasificación general de conceptos

### 3.1 Hechos o registros fuente de verdad

Son conceptos que representan hechos, configuraciones o evidencias que deben conservarse de forma trazable:

- Company / Empresa;
- User / Usuario;
- Seller / Vendedor;
- Customer / Cliente;
- Supplier / Proveedor;
- Partner / Socio;
- Sale / Venta;
- Invoice / Factura;
- Collection / Cobro;
- Expense / Gasto u obligación;
- Payment / Pago;
- RecurringExpense / Gasto recurrente;
- SalesCommission / Comisión de venta;
- TaxObligation / Obligación fiscal confirmada;
- PartnerWithdrawal / Retiro de socio;
- FinancialAccount / Cuenta financiera;
- CashMovement / Movimiento de caja;
- AccountTransfer / Transferencia entre cuentas propias;
- Document / Documento;
- Evidence / Evidencia;
- Reconciliation / Conciliación;
- Allocation / Asignación de importe;
- AIProposal / Propuesta de IA;
- Category / Categoría;
- AuditEvent / Evento de auditoría.

### 3.2 Posiciones y proyecciones derivadas

No representan un hecho económico independiente y no deben convertirse en una segunda fuente de verdad:

- Receivable / Cuenta por cobrar;
- Payable / Cuenta por pagar;
- saldo pendiente de facturar;
- saldo pendiente de cobrar;
- saldo vencido;
- estado de facturación de una venta;
- estado de cobro de una venta;
- estado de pago de un gasto;
- saldo pendiente de una comisión;
- saldo de una cuenta financiera;
- caja total;
- caja comprometida;
- caja libre estimada;
- forecast;
- obligación fiscal estimada;
- totales y KPIs del dashboard.

La implementación podrá materializar técnicamente algunas proyecciones por rendimiento, pero nunca deben convertirse en una fuente de verdad distinta de los hechos que las originan.

---

## 4. Empresa

### Definición

La Empresa es el contexto organizativo y financiero al que pertenecen todos los hechos de ControlPyme.

### Responsabilidades conceptuales

Define, entre otros:

- identidad de la empresa;
- moneda base;
- identificación fiscal;
- parámetros fiscales básicos;
- vendedores;
- cuentas financieras;
- categorías;
- gastos recurrentes;
- usuarios y permisos.

### Regla

En el MVP existe una empresa por workspace.

---

## 5. Usuario

### Definición

Persona autenticada que interactúa con ControlPyme.

Un Usuario representa capacidad de acceso, no necesariamente un rol económico.

### D-DOM-006 — Usuario y rol económico son conceptos distintos

Un vendedor o socio puede tener usuario, pero no es obligatorio que toda persona económica tenga acceso al sistema.

Ejemplos:

- un vendedor puede existir aunque nunca ingrese a la web;
- un socio puede existir solo para registrar retiros;
- un administrador puede no ser vendedor ni socio.

---

## 6. Vendedor

### Definición

Persona responsable comercialmente de ventas y a la que pueden corresponder comisiones.

### Información conceptual mínima

- identidad;
- estado activo/inactivo;
- porcentaje de comisión vigente o configuración equivalente;
- asociación opcional con un usuario.

### Regla

La comisión pertenece al vendedor como rol económico, no al usuario autenticado.

---

## 7. Cliente y proveedor

### Cliente

Contraparte a la que la empresa vende y de la que espera cobrar.

### Proveedor

Contraparte frente a la que la empresa asume una obligación o realiza un pago.

### D-DOM-007 — Cliente y proveedor no son roles mutuamente excluyentes

Una misma persona o empresa puede actuar como cliente y proveedor. La representación técnica se decidirá posteriormente, pero el producto no debe asumir que son identidades incompatibles.

---

## 8. Venta

### Definición

La Venta es el hecho económico comercial confirmado mediante el cual la empresa reconoce que ha vendido un bien o servicio a un cliente por un importe determinado.

### La Venta sí representa

- el hecho comercial;
- el importe económico acordado;
- el cliente;
- el vendedor responsable;
- el concepto o descripción;
- la fecha económica;
- las condiciones esperadas de cobro.

### La Venta no representa

- una factura;
- un cobro;
- un movimiento bancario;
- una comisión ya pagada.

### D-DOM-008 — La Venta origina el derecho económico a cobrar

Una Venta confirmada genera conceptualmente una posición por cobrar aunque todavía no exista factura.

Esto permite que una venta esté simultáneamente:

- pendiente de facturación;
- pendiente de cobro.

### D-DOM-009 — La Venta oficial nace al confirmarse

Los datos extraídos por IA antes de la confirmación son una Propuesta, no una Venta oficial.

---

## 9. Cuenta por cobrar / Receivable

### Definición

Es la posición financiera que expresa cuánto dinero sigue debiendo un cliente como consecuencia de ventas confirmadas y sus ajustes.

### D-DOM-010 — La Cuenta por cobrar es derivada

No se crea manualmente como un segundo hecho financiero independiente.

Conceptualmente:

`Cuenta por cobrar pendiente = derecho generado por ventas y ajustes - cobros aplicados`

La fórmula detallada se cerrará en CPY-BASE-03.

### Consecuencia

Registrar una Venta y además crear una Cuenta por cobrar con el mismo total no debe producir dos importes pendientes.

---

## 10. Factura

### Definición

La Factura es la representación estructurada de un documento comercial/fiscal emitido o recibido.

### D-DOM-011 — La Factura es documento, no hecho económico ni dinero

Una factura emitida no crea por sí sola una nueva venta ni una segunda cuenta por cobrar.

Una factura recibida no crea por sí sola un nuevo gasto si la obligación económica ya está registrada.

### Factura emitida

Puede documentar una o varias porciones de ventas confirmadas.

### Factura recibida

Puede documentar uno o varios gastos u obligaciones confirmadas.

### D-DOM-012 — Se permiten relaciones parciales entre Venta y Factura

Una venta puede estar asociada a varias facturas.

El modelo conceptual también debe admitir que una factura pueda documentar más de una operación, aunque la UX del MVP pueda priorizar casos simples.

### Factura sin operación asociada

Una factura puede ingresar antes de que exista la Venta o Gasto correspondiente. En ese caso queda pendiente de conciliación.

**No debe modificar automáticamente ventas, gastos, cuentas por cobrar o cuentas por pagar.**

El sistema podrá proponer crear o identificar el hecho económico correspondiente.

---

## 11. Documento

### Definición

Artefacto recibido o generado que contiene información: PDF, imagen, archivo, comprobante u otro soporte documental.

### D-DOM-013 — Documento e Invoice son conceptos distintos

El Documento representa el artefacto físico/digital.

La Factura representa la interpretación estructurada de un documento fiscal/comercial.

Un Documento puede:

- contener una factura;
- contener un comprobante de transferencia;
- respaldar un gasto;
- respaldar un cobro;
- todavía no estar clasificado.

---

## 12. Evidencia

### Definición

La Evidencia expresa de dónde proviene o qué respalda un dato u operación.

Puede incluir:

- documento;
- mensaje de WhatsApp;
- registro manual;
- fila de importación bancaria;
- referencia externa;
- resultado de OCR conservado.

### D-DOM-014 — Evidencia no equivale a verdad financiera

Una evidencia puede respaldar un hecho, pero no lo crea automáticamente sin pasar por las reglas de validación correspondientes.

---

## 13. Cobro

### Definición

El Cobro es el hecho de liquidación mediante el cual la empresa recibe dinero de un cliente y reduce total o parcialmente un derecho de cobro.

### D-DOM-015 — Un Cobro confirmado afecta obligación y caja

Cuando un Cobro se confirma:

1. se aplica a una o más porciones pendientes del cliente;
2. reduce la Cuenta por cobrar correspondiente;
3. representa dinero real recibido;
4. debe quedar asociado a un Movimiento de caja entrante;
5. puede generar Comisión de venta.

### D-DOM-016 — Un Cobro puede ser parcial

Una venta puede recibir múltiples cobros.

Un Cobro puede cancelar una o varias facturas/porciones pendientes del mismo cliente mediante Asignaciones de importe.

### Cobro informado pero no confirmado

Si la IA interpreta “me pagó Juan $300.000”, esa información es inicialmente una Propuesta. Solo tras la validación correspondiente se convierte en Cobro confirmado.

---

## 14. Gasto / obligación

### Definición

El Gasto representa un hecho económico confirmado que genera un coste u obligación para la empresa, independientemente de que exista factura o pago.

### El Gasto sí representa

- la naturaleza de la obligación;
- proveedor cuando corresponda;
- categoría;
- importe esperado o definitivo según el caso;
- fecha económica;
- vencimiento cuando exista.

### El Gasto no representa

- el documento recibido;
- el pago;
- el movimiento de caja.

### D-DOM-017 — Un gasto puede existir antes de pagarse o documentarse

Esto permite reconocer obligaciones conocidas y prever su impacto antes del egreso monetario.

---

## 15. Cuenta por pagar / Payable

### Definición

Es la posición financiera que expresa cuánto queda pendiente de cancelar por gastos y otras obligaciones confirmadas.

### D-DOM-018 — La Cuenta por pagar es derivada

No se crea como un hecho separado si el Gasto u obligación ya existe.

Conceptualmente:

`Cuenta por pagar pendiente = obligaciones confirmadas - pagos aplicados`

Las obligaciones de comisión e impuestos pueden participar en posiciones de pago pero conservarán su identidad funcional propia.

---

## 16. Pago

### Definición

El Pago es el hecho de liquidación mediante el cual sale dinero de la empresa para cancelar total o parcialmente una obligación.

### D-DOM-019 — Un Pago confirmado afecta obligación y caja

Cuando se confirma:

1. reduce una o más obligaciones mediante Asignaciones;
2. representa dinero real saliente;
3. debe quedar asociado a un Movimiento de caja saliente.

### D-DOM-020 — El Pago es reutilizable para diferentes obligaciones liquidables

Puede utilizarse para cancelar:

- gastos/proveedores;
- comisiones;
- obligaciones fiscales.

Los retiros de socios se mantienen conceptualmente separados porque no representan cancelación de un gasto operativo.

---

## 17. Gasto recurrente

### Definición

Regla o compromiso repetitivo conocido de antemano que permite anticipar obligaciones futuras.

Ejemplos:

- alquiler;
- gestoría;
- salarios;
- software;
- servicios;
- seguros.

### D-DOM-021 — El Gasto recurrente no es todavía un Gasto real

Un Gasto recurrente es una fuente de previsión.

Genera ocurrencias esperadas para forecast. Cuando una ocurrencia se reconoce como obligación real, se convierte o da origen a un Gasto confirmado.

### D-DOM-022 — Estimado y definitivo deben coexistir históricamente

Si se esperaba $150.000 y finalmente el gasto fue $168.420, el sistema debe conservar que hubo una previsión de $150.000 y una obligación definitiva de $168.420.

---

## 18. Comisión de venta

### Definición

Obligación económica a favor de un vendedor originada por el cobro efectivo de una venta.

### D-DOM-023 — La Comisión se origina en el Cobro, no en la Venta

Una venta no cobrada no genera comisión ganada.

### D-DOM-024 — La Comisión debe conservar trazabilidad de origen

Cada comisión debe poder explicar:

- vendedor;
- venta;
- cobro que la generó;
- base neta considerada;
- porcentaje aplicado;
- importe generado.

### D-DOM-025 — Comisión generada y Comisión pagada son hechos distintos

La comisión pendiente representa una obligación de la empresa.

Su pago se realiza mediante un Pago y produce salida real de caja.

---

## 19. Obligación fiscal

### Definición

Obligación fiscal confirmada que la empresa reconoce como deuda frente a la autoridad fiscal.

### D-DOM-026 — Estimación fiscal y Obligación fiscal no son lo mismo

La estimación fiscal es una proyección calculada.

La Obligación fiscal es un hecho confirmado.

Ambas pueden coexistir temporalmente, pero deben estar claramente diferenciadas.

### Pago fiscal

Una Obligación fiscal se cancela mediante uno o varios Pagos.

---

## 20. Socio

### Definición

Persona o entidad propietaria a la que pueden atribuirse retiros de fondos.

Puede existir sin ser usuario del sistema.

---

## 21. Retiro de socio

### Definición

Salida real de dinero de la empresa atribuida a un socio y que no representa gasto operativo.

### D-DOM-027 — Retiro de socio es categoría financiera propia

Un retiro:

- reduce caja;
- produce o se asocia a un Movimiento de caja;
- se informa por separado de gastos;
- no aumenta métricas de coste operativo.

---

## 22. Cuenta financiera

### Definición

Lugar lógico donde existe dinero de la empresa.

Ejemplos:

- cuenta bancaria;
- billetera digital;
- efectivo;
- otra cuenta monetaria.

### D-DOM-028 — El saldo no se edita como un número aislado

El saldo de una Cuenta financiera se deriva de su posición inicial y de Movimientos de caja confirmados.

Si se necesita corregir un saldo, la corrección deberá ser explicable mediante un ajuste monetario auditado, no mediante sobrescritura silenciosa.

---

## 23. Movimiento de caja

### Definición

Representa una entrada o salida real de dinero en una Cuenta financiera.

Es la unidad conceptual que explica por qué cambia el saldo de una cuenta.

### Puede originarse por

- Cobro;
- Pago;
- Retiro de socio;
- Transferencia entre cuentas;
- saldo inicial;
- ajuste monetario autorizado;
- movimiento bancario importado aún pendiente de clasificación.

### D-DOM-029 — Un movimiento bancario puede ser real aunque todavía no esté clasificado

Si el sistema importa un movimiento confirmado por una fuente financiera, ese dinero ya forma parte de la caja aunque todavía no se haya determinado si corresponde a venta, gasto, transferencia, retiro u otro concepto.

### D-DOM-030 — Clasificar no debe duplicar caja

Cuando un Movimiento de caja existente se concilia con un Cobro, Pago u otra operación, debe quedar vinculado a esa operación. No debe generarse otro movimiento monetario por la misma realidad.

---

## 24. Transferencia entre cuentas propias

### Definición

Movimiento de fondos entre dos Cuentas financieras pertenecientes a la empresa.

### D-DOM-031 — La transferencia no es ingreso ni gasto

Una transferencia produce:

- salida en una cuenta;
- entrada en otra;
- efecto neto cero sobre caja consolidada, salvo comisiones externas que deberán tratarse por separado.

Este concepto se incorpora formalmente al modelo inicial porque es necesario para evitar interpretar transferencias internas como ingresos o gastos.

---

## 25. Asignación de importe

### Definición

Relación cuantitativa que indica qué parte de un importe de un registro se aplica a otro.

### Ejemplos

- $300.000 de una factura aplicados a una venta de $500.000;
- $121.000 de un cobro aplicados a una factura;
- $50.000 de un pago aplicados a un gasto;
- un pago distribuido entre varias obligaciones.

### D-DOM-032 — Las asignaciones son necesarias para soportar parciales y relaciones N:M

No basta con guardar una relación “está asociado con”. Debe poder explicarse cuánto se aplicó y cuánto queda pendiente.

La implementación técnica podrá usar diferentes tipos de asignación según contexto; esta decisión se tomará posteriormente.

---

## 26. Conciliación

### Definición

Proceso y registro mediante el cual ControlPyme determina que dos o más elementos representan partes relacionadas de una misma realidad financiera.

### Ejemplos

- Venta ↔ Factura;
- Cobro ↔ factura / saldo por cobrar;
- Movimiento bancario ↔ Cobro;
- Gasto ↔ Factura recibida;
- Movimiento bancario ↔ Pago;
- Pago ↔ Comisiones pendientes;
- Pago ↔ Obligación fiscal.

### D-DOM-033 — Conciliación y Asignación son conceptos distintos

- La Conciliación expresa la decisión de relación y su trazabilidad.
- La Asignación expresa el importe cuantitativo aplicado cuando corresponde.

### Información conceptual de conciliación

Debe poder conservar:

- origen de la propuesta;
- confianza automática;
- usuario que confirmó o rechazó;
- fecha;
- elementos relacionados;
- diferencias detectadas;
- asignaciones resultantes.

---

## 27. Propuesta de IA

### Definición

Resultado estructurado producido por IA que todavía no forma parte de la verdad financiera.

### Puede proponer

- una Venta a partir de texto;
- un Gasto;
- campos extraídos de una Factura;
- clasificación documental;
- una Conciliación;
- detección de duplicados;
- correcciones o anomalías.

### D-DOM-034 — La Propuesta de IA debe conservarse como antecedente

Debe poder saberse posteriormente:

- qué recibió la IA;
- qué propuso;
- con qué confianza;
- qué confirmó o corrigió la persona.

La política detallada de retención y confianza se definirá en CPY-BASE-11.

---

## 28. Categoría

### Definición

Clasificación funcional utilizada principalmente para analizar gastos y otras operaciones.

### D-DOM-035 — La Categoría no determina la realidad monetaria

Cambiar una categoría puede cambiar reportes de clasificación, pero no debe alterar por sí misma importes, obligaciones o caja.

---

## 29. Evento de auditoría

### Definición

Registro histórico que explica acciones y modificaciones realizadas sobre información relevante.

### Debe permitir responder

- qué ocurrió;
- cuándo;
- quién actuó;
- desde qué canal;
- qué valor existía antes;
- qué valor quedó después;
- qué propuesta de IA intervino;
- qué evidencia estaba asociada.

### D-DOM-036 — Auditoría y hecho económico son conceptos distintos

El Evento de auditoría describe la historia del sistema. No sustituye a la Venta, Cobro, Pago u otro hecho financiero.

---

## 30. Fechas: vocabulario obligatorio

### D-DOM-037 — No usar “fecha” sin contexto cuando el significado financiero sea distinto

El producto debe distinguir conceptualmente:

- **fecha económica:** cuándo ocurrió o se reconoce el hecho;
- **fecha de emisión:** cuándo se emitió un documento;
- **fecha de vencimiento:** cuándo se espera que la obligación sea cancelada;
- **fecha de cobro:** cuándo se recibió el dinero;
- **fecha de pago:** cuándo salió el dinero;
- **fecha de registro:** cuándo se cargó la información en ControlPyme.

Estas fechas pueden ser diferentes.

---

## 31. Estados: principio conceptual

### D-DOM-038 — Los estados financieros se calculan a partir de hechos

Ejemplos:

Una Venta puede resultar:

- no facturada;
- parcialmente facturada;
- facturada;
- pendiente de cobro;
- parcialmente cobrada;
- cobrada;
- vencida.

Un Gasto puede resultar:

- pendiente;
- parcialmente pagado;
- pagado;
- vencido.

Estos estados deben derivarse de importes, fechas y asignaciones; no ser interruptores manuales independientes.

Las máquinas de estados formales se definirán en CPY-BASE-04.

---

## 32. Flujo conceptual de ingresos

```text
Propuesta de IA / carga manual
          ↓ confirmación
        Venta
          ↓
Posición por cobrar
          ↓
Factura(s) ── conciliación/asignación ── Venta
          ↓
Cobro(s) ── asignación ── saldo pendiente
          ↓
Movimiento de caja entrante
          ↓
Comisión generada
          ↓
Pago de comisión
          ↓
Movimiento de caja saliente
```

La Factura no crea caja y el Cobro no debe duplicar una Venta.

---

## 33. Flujo conceptual de egresos

```text
Gasto recurrente / propuesta / carga manual
                 ↓
              Gasto
                 ↓
         Posición por pagar
                 ↓
Factura/comprobante ─ conciliación ─ Gasto
                 ↓
              Pago(s)
                 ↓
        Movimiento de caja saliente
```

Un gasto puede existir sin factura y una factura puede estar pendiente de conciliación sin crear automáticamente un segundo gasto.

---

## 34. Flujo conceptual de movimiento bancario importado

```text
Extracto / integración bancaria
            ↓
     Movimiento de caja real
            ↓
       Sin clasificar
            ↓ conciliación
Cobro / Pago / Transferencia / Retiro / otro origen
```

### Regla crítica

La conciliación clasifica o relaciona el movimiento existente. No crea un segundo movimiento monetario.

---

## 35. Relaciones conceptuales principales

| Concepto A | Relación | Concepto B | Cardinalidad conceptual |
|---|---|---|---|
| Cliente | realiza/recibe | Venta | 1:N |
| Vendedor | origina comercialmente | Venta | 1:N |
| Venta | se documenta mediante | Factura | N:M mediante asignaciones |
| Venta | origina | posición por cobrar | derivada |
| Cobro | se aplica a | posiciones/facturas | N:M mediante asignaciones |
| Cobro | origina o utiliza | Movimiento de caja entrante | una realidad monetaria |
| Cobro | genera | Comisión | 1:N según reglas |
| Proveedor | participa en | Gasto | 1:N |
| Gasto | se documenta mediante | Factura/Documento | N:M posible |
| Gasto | origina | posición por pagar | derivada |
| Pago | se aplica a | obligaciones | N:M mediante asignaciones |
| Pago | origina o utiliza | Movimiento de caja saliente | una realidad monetaria |
| Comisión | se cancela mediante | Pago | N:M posible |
| Obligación fiscal | se cancela mediante | Pago | N:M posible |
| Socio | recibe | Retiro | 1:N |
| Retiro | origina o utiliza | Movimiento de caja saliente | una realidad monetaria |
| Transferencia | genera | Movimientos de caja | 1 salida + 1 entrada |
| Documento/Evidencia | respalda | operaciones | N:M |
| Propuesta IA | propone | operación/conciliación/extracción | 1:N posible |
| AuditEvent | registra historia de | cualquier objeto relevante | N:1 / N:M contextual |

---

## 36. Conceptos explícitamente derivados

### Cuenta por cobrar

Derivada de ventas, ajustes y cobros aplicados.

### Cuenta por pagar

Derivada de gastos/obligaciones, ajustes y pagos aplicados.

### Estado de facturación

Derivado de importes de Venta versus asignaciones de Facturas.

### Estado de cobro

Derivado del derecho económico versus Cobros aplicados.

### Estado de pago

Derivado de obligación versus Pagos aplicados.

### Saldo de cuenta

Derivado de posición inicial y Movimientos de caja.

### Caja total

Suma de saldos de cuentas incluidas en caja.

### Caja comprometida y libre

Proyecciones derivadas cuya definición exacta se cerrará en CPY-BASE-07.

### Forecast

Proyección temporal construida con saldos reales y eventos esperados/confirmados.

---

## 37. Qué no debe ocurrir

El modelo debe impedir conceptualmente estos errores:

1. contar una Venta y una Factura como dos ingresos;
2. contar un Cobro manual y el movimiento bancario importado como dos entradas;
3. crear una Cuenta por cobrar adicional al registrar una Venta;
4. crear un segundo Gasto al asociar una factura a un gasto existente;
5. marcar una venta como cobrada sin que exista liquidación monetaria;
6. marcar un gasto como pagado sin un pago real;
7. considerar una transferencia interna como ingreso o gasto;
8. considerar un retiro de socio como gasto operativo;
9. considerar una estimación fiscal como obligación confirmada;
10. convertir automáticamente una interpretación de IA en verdad financiera sin aplicar la política de confianza correspondiente.

---

## 38. Vocabulario oficial inicial

| Español de producto | Inglés de referencia | Significado |
|---|---|---|
| Empresa | Company | contexto organizativo |
| Usuario | User | identidad con acceso |
| Vendedor | Seller | rol comercial |
| Cliente | Customer | contraparte de ventas |
| Proveedor | Supplier | contraparte de gastos |
| Venta | Sale | hecho económico comercial |
| Factura | Invoice | documento comercial/fiscal estructurado |
| Cuenta por cobrar | Receivable | posición derivada pendiente de cobro |
| Cobro | Collection | liquidación entrante |
| Gasto | Expense | hecho económico/obligación |
| Cuenta por pagar | Payable | posición derivada pendiente de pago |
| Pago | Payment | liquidación saliente |
| Gasto recurrente | RecurringExpense | fuente de obligaciones previstas |
| Comisión | SalesCommission | obligación a vendedor generada por cobro |
| Obligación fiscal | TaxObligation | deuda fiscal confirmada |
| Socio | Partner | propietario |
| Retiro de socio | PartnerWithdrawal | salida no operativa a socio |
| Cuenta financiera | FinancialAccount | ubicación monetaria |
| Movimiento de caja | CashMovement | cambio real de saldo |
| Transferencia entre cuentas | AccountTransfer | movimiento interno de fondos |
| Documento | Document | artefacto digital/físico |
| Evidencia | Evidence | procedencia o respaldo |
| Conciliación | Reconciliation | decisión de relación |
| Asignación | Allocation | importe aplicado entre conceptos |
| Propuesta de IA | AIProposal | interpretación pendiente de verdad |
| Categoría | Category | clasificación analítica |
| Evento de auditoría | AuditEvent | historia de acciones/cambios |

---

## 39. Decisiones nuevas incorporadas al modelo inicial

Respecto de la lista de dominio original, esta baseline incorpora explícitamente tres conceptos adicionales:

### AccountTransfer / Transferencia entre cuentas

Necesario para no confundir movimientos internos con ingresos o gastos.

### Allocation / Asignación de importe

Necesario para representar parciales y relaciones muchos-a-muchos de forma cuantitativa.

### AIProposal / Propuesta de IA

Necesario para conservar la separación entre interpretación automática y verdad financiera.

---

## 40. Decisiones que se posponen deliberadamente

Este documento no define todavía:

- fórmulas exactas de IVA;
- reglas de prorrateo neto/IVA en cobros parciales;
- tratamiento de notas de crédito y devoluciones;
- política exacta de anulaciones y ajustes;
- tolerancias de conciliación;
- tratamiento de diferencias de centavos;
- reglas de vencimiento;
- fórmula exacta de caja comprometida;
- horizonte de forecast;
- estados formales y transiciones;
- permisos detallados por acción;
- estructura de base de datos;
- APIs;
- stack técnico.

Estos puntos pertenecen a las etapas siguientes.

---

## 41. Resultado de la etapa

Con este modelo conceptual quedan fijadas las fronteras principales entre:

- operación económica;
- documento;
- derecho u obligación pendiente;
- liquidación;
- dinero real;
- planificación;
- propuesta de IA;
- conciliación;
- auditoría.

La siguiente etapa debe ser **CPY-BASE-03 — Reglas financieras**, donde se convertirán estas relaciones conceptuales en reglas deterministas, fórmulas y condiciones verificables.

<!-- END CPY-BASE-02 v0.1 -->


---

## FUENTE CPY-BASE-03 v0.1

**Archivo original:** `03_reglas_financieras_v0.1.md`

<!-- BEGIN CPY-BASE-03 v0.1 -->

# ControlPyme AI — Reglas financieras

**Documento:** CPY-BASE-03  
**Versión:** 0.1  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-08-31  
**Dependencias:** CPY-BASE-01, CPY-BASE-02

---

## 1. Objetivo

Definir las reglas financieras deterministas de ControlPyme AI antes de diseñar estados formales, UX o arquitectura técnica.

Este documento establece:

- qué importes representan realidad económica y cuáles representan dinero;
- cómo se calculan venta, facturación, cuentas por cobrar, cobros, gastos, cuentas por pagar y pagos;
- cómo funcionan los parciales;
- cuándo se generan comisiones;
- cómo se trata el IVA inicialmente;
- cómo afectan retiros, transferencias y movimientos no conciliados;
- invariantes que ninguna implementación puede violar.

Las reglas de este documento son funcionales. No prescriben tablas, servicios, APIs ni tecnologías.

---

# 2. Convenciones monetarias

## R-MON-001 — Una moneda base por empresa

Todos los cálculos oficiales del MVP se expresan en la moneda base configurada para la empresa.

La multimoneda avanzada queda fuera del MVP.

## R-MON-002 — Los importes deben respetar la precisión de la moneda

Todo importe confirmado se redondea según la precisión monetaria aplicable a la moneda base.

Para monedas con dos decimales, los importes oficiales se expresan a centavos.

No debe existir una discrepancia entre el importe financiero oficial y el importe mostrado causada por precisión oculta.

## R-MON-003 — El redondeo se realiza en el punto donde nace el importe financiero

Ejemplo con IVA:

`IVA = redondear(neto × tasa_iva)`

`Total = neto + IVA`

No debe recalcularse repetidamente un importe histórico utilizando una precisión distinta.

## R-MON-004 — Los importes de operaciones ordinarias no pueden ser negativos

Venta, Cobro, Gasto, Pago, Comisión, Obligación fiscal y Retiro se registran con importes positivos.

Devoluciones, notas de crédito, anulaciones y ajustes tendrán tratamiento explícito y no se representarán mediante importes negativos improvisados. Su mecanismo se cerrará en CPY-BASE-06.

## R-MON-005 — Las diferencias de redondeo no pueden crear saldos residuales perpetuos

Cuando una operación queda económicamente completada dentro de la tolerancia monetaria definida, el sistema debe poder cerrar el saldo mediante una regla de ajuste explícita y auditable.

La tolerancia exacta se definirá junto con conciliación y excepciones.

---

# 3. Neto, IVA y total

## R-TAXBASE-001 — La operación económica se separa de sus impuestos

Cuando existe IVA conocido, una Venta o Gasto distingue como mínimo:

- importe neto;
- IVA;
- importe total.

`Total = Neto + IVA`

## R-TAXBASE-002 — La tasa de IVA puede ser cero

El modelo funcional debe admitir operaciones exentas/no gravadas o con tasa 0 cuando corresponda.

## R-TAXBASE-003 — El importe económico de ventas se mide neto de IVA

Los indicadores de actividad comercial como “vendido” se expresan por defecto sobre importe neto sin IVA.

Razón: el IVA no representa ingreso económico propio de la empresa.

## R-TAXBASE-004 — Las posiciones de cobro se miden por el total monetario

La cuenta por cobrar de una Venta incluye el importe total que el cliente debe entregar:

`Derecho de cobro total = Neto + IVA`

Por tanto, una venta de 330.000 + 21% IVA genera:

- vendido neto: 330.000;
- IVA: 69.300;
- total a cobrar: 399.300.

## R-TAXBASE-005 — Los gastos económicos y las obligaciones de pago se distinguen

Cuando el IVA de una compra está identificado:

- el análisis económico puede mostrar neto e IVA separadamente;
- la cuenta por pagar refleja el total monetario exigible al proveedor.

La política fiscal sobre si ese IVA es computable se trata separadamente.

---

# 4. Venta

## R-SAL-001 — Una Venta confirmada reconoce el hecho económico

Al confirmarse una Venta:

- aumenta el importe vendido;
- nace el derecho económico a cobrar;
- puede alimentar forecast;
- no aumenta caja;
- no implica facturación.

## R-SAL-002 — La Venta nace con importes económicamente consistentes

Si se informa neto y tasa de IVA:

`IVA = redondear(neto × tasa)`

`Total = neto + IVA`

Si se informa un total como dato principal, la interpretación debe mostrar claramente cómo se obtuvo la descomposición antes de confirmar.

## R-SAL-003 — La Venta puede existir sin Factura

La ausencia de Factura no impide:

- que la Venta cuente como vendida;
- que exista saldo por cobrar;
- que exista fecha esperada de cobro.

## R-SAL-004 — La Venta puede existir sin Cobro

Una Venta no cobrada sigue formando parte de ventas y cuentas por cobrar, sin afectar caja.

## R-SAL-005 — El vendedor y su regla de comisión quedan determinados al confirmar la Venta

La Venta conserva la regla de comisión aplicable en el momento de su confirmación.

Modificar posteriormente el porcentaje configurado del Vendedor afecta a nuevas ventas, no recalcula automáticamente ventas históricas.

Razón: evitar que un cambio de configuración altere obligaciones económicas ya pactadas.

## R-SAL-006 — La fecha de vencimiento debe ser explícita o derivable

Si la Venta tiene fecha de vencimiento explícita, esa fecha prevalece.

Si tiene un plazo de `N` días y no una fecha explícita:

`Vencimiento = fecha económica de la Venta + N días calendario`

Los días hábiles quedan fuera del MVP inicial salvo configuración futura.

## R-SAL-007 — Una modificación material posterior debe conservar historial

Cambios en cliente, importe, IVA, vendedor, condición de cobro o fecha económica después de existir facturación/cobros relacionados no pueden comportarse como una sobrescritura silenciosa.

El mecanismo exacto de corrección/anulación se cerrará en CPY-BASE-06.

---

# 5. Facturación de ventas

## R-INV-001 — Una Factura no crea una nueva Venta

Registrar una Factura vinculada a una Venta existente:

- cambia la posición de facturación;
- aporta evidencia;
- puede afectar estimaciones fiscales;
- no crea otra venta;
- no crea otra cuenta por cobrar;
- no crea caja.

## R-INV-002 — El progreso de facturación se mide sobre la base económica neta

Para una Venta:

`Neto pendiente de facturar = Neto de Venta - Neto de Facturas asignado a la Venta`

Se usa la base neta porque la factura documenta el hecho económico y el IVA puede variar por redondeos o tratamiento fiscal.

## R-INV-003 — Facturación no asignada no se atribuye automáticamente a una Venta

Una Factura cargada pero no conciliada no modifica el estado de facturación de ninguna Venta.

## R-INV-004 — Una Venta puede documentarse con varias Facturas

La suma de los importes netos asignados de las Facturas determina el avance de facturación.

## R-INV-005 — Una Factura puede documentar más de una Venta

La suma de sus asignaciones determina qué porción de la Factura corresponde a cada Venta.

La UX del MVP puede priorizar el caso 1 Factura → 1 Venta, pero las reglas no deben impedir relaciones N:M.

## R-INV-006 — No se puede sobreasignar una Factura

`Suma de asignaciones de una Factura <= neto utilizable de la Factura`

Cualquier diferencia queda sin asignar y pendiente de resolución.

## R-INV-007 — No se puede sobreasignar facturación a una Venta sin una excepción explícita

`Suma de netos facturados asignados <= neto de Venta`

Si una Factura supera el importe pendiente de la Venta, el sistema debe señalar una diferencia en vez de declararla conciliada automáticamente.

## R-INV-008 — Estados de facturación derivados

Para una Venta:

- **No facturada:** asignado = 0.
- **Parcialmente facturada:** 0 < asignado < neto Venta.
- **Facturada:** asignado = neto Venta dentro de tolerancia.
- **Con diferencia:** existe incompatibilidad que requiere resolución.

---

# 6. Cuenta por cobrar

## R-REC-001 — La cuenta por cobrar se deriva de Ventas confirmadas

Para una Venta sin ajustes:

`Saldo por cobrar = Total Venta - Cobros asignados a la Venta`

## R-REC-002 — Facturar no modifica por sí solo la cuenta por cobrar

La Venta ya creó el derecho económico.

La Factura documenta ese derecho, pero no lo duplica.

## R-REC-003 — Solo la parte asignada de un Cobro reduce una cuenta por cobrar

Si entra dinero pero todavía no se sabe qué Venta cancela, la caja cambia pero las cuentas por cobrar específicas no.

## R-REC-004 — El saldo por cobrar no puede quedar negativo por una asignación ordinaria

Una asignación de Cobro no puede superar el saldo pendiente de su objetivo.

El exceso debe quedar sin asignar o tratarse mediante una operación explícita.

## R-REC-005 — Estado de cobro derivado

Para una Venta:

- **Pendiente de cobro:** cobrado asignado = 0 y saldo > 0.
- **Parcialmente cobrada:** 0 < cobrado asignado < total exigible.
- **Cobrada:** saldo = 0 dentro de tolerancia.

## R-REC-006 — Una Venta está vencida si existe saldo pendiente después de su vencimiento

A una fecha de corte `T`:

`Vencida = saldo por cobrar > 0 AND vencimiento < T`

El hecho de estar parcialmente cobrada no impide que el saldo remanente esté vencido.

## R-REC-007 — El importe vencido es el saldo pendiente, no el total original

Ejemplo:

Venta total: 121.000  
Cobrado: 100.000  
Saldo: 21.000  
Vencida: sí

`Importe vencido = 21.000`

---

# 7. Cobros

## R-COL-001 — Un Cobro confirmado representa dinero real recibido

Un Cobro confirmado:

- aumenta caja por su importe monetario total;
- debe utilizar o generar una única realidad monetaria;
- puede reducir cuentas por cobrar mediante asignaciones;
- puede generar comisiones sobre la parte aplicable.

## R-COL-002 — Un Cobro puede estar total o parcialmente sin imputar

Se define:

`Cobro no imputado = importe Cobro - suma de asignaciones`

La parte no imputada:

- sí forma parte de caja;
- no reduce todavía una Venta concreta;
- no genera comisión de venta todavía;
- representa funcionalmente un anticipo o saldo a favor del cliente hasta su asignación.

## R-COL-003 — No se exige una conciliación falsa para registrar dinero real

Si el dinero está confirmado pero la Venta correspondiente es desconocida, debe registrarse la realidad monetaria y dejarse pendiente de asignación.

## R-COL-004 — Un Cobro puede cancelar varias Ventas/Facturas del mismo cliente

Las asignaciones indican cuánto aplica a cada obligación.

## R-COL-005 — La suma de asignaciones no puede superar el Cobro

`Suma asignaciones <= importe Cobro`

## R-COL-006 — Una asignación no puede superar el saldo pendiente de destino

No se permite utilizar una asignación ordinaria para producir saldo por cobrar negativo.

## R-COL-007 — La fecha de Cobro es la fecha monetaria efectiva

Para caja y devengo de comisión se utiliza la fecha en que el dinero fue efectivamente recibido según la evidencia disponible.

La fecha de registro en ControlPyme puede ser posterior.

## R-COL-008 — Cobro manual + movimiento bancario posterior no son dos entradas

Si un Cobro ya generó una entrada de caja y posteriormente aparece el mismo movimiento bancario, la conciliación debe reutilizar la misma realidad monetaria.

## R-COL-009 — Movimiento bancario primero + Cobro después tampoco duplica caja

Si el Movimiento de caja importado ya existe, confirmar su clasificación como Cobro lo relaciona y asigna; no crea otra entrada.

## R-COL-010 — Un Cobro sin cliente identificado permanece sin clasificar o parcialmente clasificado

No se debe inventar un cliente o una Venta únicamente para poder cerrar el flujo.

---

# 8. Descomposición neto/IVA de cobros parciales

## R-COLNET-001 — La parte económica cobrada de una Venta se calcula proporcionalmente

Para una Venta de un único tratamiento IVA en el MVP:

`Proporción cobrada acumulada = min(cobro asignado acumulado / total Venta, 1)`

`Neto cobrado acumulado = neto Venta × proporción cobrada acumulada`

El resultado oficial se redondea según la precisión monetaria.

## R-COLNET-002 — El cálculo debe ser acumulativo para evitar deriva por redondeos

Para cada nuevo Cobro asignado:

`Neto nuevo reconocido = Neto cobrado acumulado objetivo - Neto cobrado previamente reconocido`

Así, al cobrarse el 100%, el neto cobrado acumulado debe ser exactamente igual al neto de la Venta.

## R-COLNET-003 — Cobros no asignados no tienen base neta de Venta

Mientras un Cobro no esté asignado a una Venta:

- no se atribuye neto vendido cobrado;
- no se atribuye IVA correspondiente a esa Venta;
- no genera comisión.

---

# 9. Gastos

## R-EXP-001 — Un Gasto confirmado reconoce una obligación económica

Al confirmarse un Gasto definitivo:

- aumenta el gasto económico;
- genera posición por pagar por el total monetario pendiente;
- puede alimentar forecast;
- no reduce caja hasta que exista Pago.

## R-EXP-002 — Un Gasto puede existir sin Factura

Una obligación conocida puede registrarse y controlarse antes de recibir documentación.

## R-EXP-003 — Recibir Factura no duplica un Gasto existente

Si la Factura recibida corresponde a un Gasto ya registrado, debe documentarlo mediante conciliación/asignación.

## R-EXP-004 — Una Factura recibida sin Gasto asociado no crea silenciosamente una segunda realidad

Queda pendiente de conciliación o puede originar una propuesta para crear el Gasto correspondiente.

## R-EXP-005 — El análisis económico de Gasto separa neto e IVA cuando estén disponibles

El total pagadero puede ser mayor que el coste neto por incluir IVA u otros conceptos.

## R-EXP-006 — El vencimiento de Gasto funciona de forma análoga al de Venta

Si hay fecha explícita, prevalece.

Si se expresa plazo en días:

`Vencimiento = fecha económica + N días calendario`

## R-EXP-007 — Modificaciones materiales posteriores conservan historial

Un Gasto con pagos, facturas o conciliaciones relacionadas no debe reescribirse silenciosamente.

---

# 10. Cuenta por pagar

## R-PAYABLE-001 — La cuenta por pagar se deriva de obligaciones confirmadas

Para un Gasto sin ajustes:

`Saldo por pagar = Total Gasto - Pagos asignados`

## R-PAYABLE-002 — La Factura no duplica la obligación

Si el Gasto ya existe, registrar su Factura no incrementa nuevamente la cuenta por pagar.

## R-PAYABLE-003 — Solo la parte asignada de un Pago reduce una obligación

Un Pago real no imputado reduce caja, pero no cancela automáticamente un Gasto determinado.

## R-PAYABLE-004 — Estado de pago derivado

Para un Gasto:

- **Pendiente:** pagado asignado = 0 y saldo > 0.
- **Parcialmente pagado:** 0 < pagado asignado < total.
- **Pagado:** saldo = 0 dentro de tolerancia.

## R-PAYABLE-005 — Una obligación está vencida por su saldo remanente

`Vencida = saldo por pagar > 0 AND vencimiento < fecha de corte`

## R-PAYABLE-006 — El importe vencido es el saldo no pagado

No se reporta como vencido el total original cuando existe pago parcial.

---

# 11. Pagos

## R-PAY-001 — Un Pago confirmado representa salida real de dinero

Un Pago confirmado:

- reduce caja por su importe total;
- debe utilizar o generar una única realidad monetaria;
- puede reducir obligaciones mediante asignaciones.

## R-PAY-002 — Un Pago puede estar total o parcialmente sin imputar

`Pago no imputado = importe Pago - suma asignaciones`

La parte no imputada:

- ya redujo caja;
- no reduce aún una obligación específica;
- puede representar un anticipo a proveedor u otro saldo a favor.

## R-PAY-003 — No se exige asignación artificial para registrar una transferencia saliente real

Si existe evidencia del dinero salido pero no se conoce aún la obligación, el Pago/Movimiento puede quedar pendiente de imputación.

## R-PAY-004 — Un Pago puede cancelar varias obligaciones compatibles

Puede distribuirse entre:

- varios Gastos;
- varias Comisiones;
- varias Obligaciones fiscales;

siempre mediante asignaciones explícitas.

## R-PAY-005 — La suma de asignaciones no puede superar el importe pagado

`Suma asignaciones <= importe Pago`

## R-PAY-006 — Una asignación no puede exceder el saldo de la obligación

No se debe producir una cuenta por pagar negativa mediante una asignación ordinaria.

## R-PAY-007 — Pago manual + movimiento bancario importado no se duplica

Se aplica la misma regla de realidad monetaria única definida para Cobros.

---

# 12. Gastos recurrentes

## R-RECUR-001 — Una ocurrencia esperada no es todavía un Gasto confirmado

Una previsión de alquiler, software o servicio:

- afecta forecast;
- puede participar en compromisos previstos;
- no se trata como Gasto real;
- no genera cuenta por pagar confirmada hasta su reconocimiento.

## R-RECUR-002 — Confirmar la obligación reemplaza la previsión en el forecast

Cuando una ocurrencia esperada da lugar a un Gasto definitivo, el forecast no debe contar simultáneamente:

- la estimación original;
- y el Gasto real.

Debe conservarse el historial de que la previsión existió, pero evitar doble impacto futuro.

## R-RECUR-003 — Importe esperado e importe definitivo pueden diferir

Ejemplo:

Previsto: 150.000  
Definitivo: 168.420

Una vez confirmado el Gasto, la obligación financiera es 168.420.

La previsión original continúa disponible para análisis de desviación.

## R-RECUR-004 — Una ocurrencia prevista vencida no se convierte automáticamente en Gasto real

La ausencia de confirmación no autoriza al sistema a transformar una estimación en obligación confirmada.

Debe quedar como previsión vencida/pendiente de revisión según la UX que se defina.

---

# 13. Comisiones

## R-COM-001 — La comisión se gana por cobro asignado, no por Venta

Una Venta confirmada pero no cobrada genera:

`Comisión ganada = 0`

Puede mostrarse una comisión potencial para forecast, pero debe estar claramente diferenciada de la obligación generada.

## R-COM-002 — La base de comisión es el neto sin IVA

Para una Venta:

`Comisión máxima de la Venta = redondear(neto Venta × porcentaje comisión aplicable)`

## R-COM-003 — El porcentaje aplicable queda congelado con la Venta

El porcentaje utilizado es el vigente cuando la Venta fue confirmada.

Cambiar el porcentaje del Vendedor no recalcula automáticamente ventas históricas.

## R-COM-004 — La comisión parcial se calcula de forma acumulativa

Definimos:

`P = min(cobrado asignado acumulado / total Venta, 1)`

`Comisión acumulada objetivo = redondear(neto Venta × P × porcentaje comisión)`

La comisión generada por el nuevo Cobro es:

`Nueva comisión = comisión acumulada objetivo - comisión ya generada`

## R-COM-005 — El método acumulativo garantiza cierre exacto

Cuando la Venta queda 100% cobrada:

`Comisión acumulada = redondear(neto Venta × porcentaje)`

No deben quedar diferencias por sumar redondeos independientes de cada parcial.

## R-COM-006 — Un Cobro no asignado no genera comisión

El dinero puede estar en caja, pero hasta conocer qué Venta está cobrando no existe base comercial suficiente para generar una comisión concreta.

## R-COM-007 — La comisión conserva trazabilidad al Cobro que la incrementó

Cada incremento de comisión debe poder explicar:

- Venta;
- Vendedor;
- Cobro;
- importe bruto asignado;
- neto reconocido;
- porcentaje;
- comisión resultante.

## R-COM-008 — Comisión generada y comisión pagada se separan

`Comisión pendiente = comisión generada - pagos asignados a comisión`

## R-COM-009 — El pago de comisión reduce caja

Pagar una Comisión:

- disminuye su saldo pendiente;
- produce/utiliza Movimiento de caja saliente;
- no modifica el importe vendido ni cobrado de la Venta.

## R-COM-010 — Las comisiones se reportan separadamente para evitar doble lectura

Pueden formar parte del análisis económico de costes comerciales en vistas futuras, pero en el MVP deben mostrarse con identidad propia y no duplicarse dentro de “gastos” si ya están sumadas como “comisiones”.

## R-COM-011 — Devoluciones o reversos no se resuelven mediante comisión negativa improvisada

La reversión de comisiones por devoluciones, anulaciones o chargebacks se definirá explícitamente en CPY-BASE-06.

---

# 14. IVA y obligaciones fiscales

ControlPyme no realiza una liquidación fiscal oficial en el MVP. Las siguientes reglas son de control operativo y estimación.

## R-TAX-001 — Estimación fiscal y obligación fiscal confirmada se separan

Una estimación:

- ayuda a reservar caja;
- puede cambiar automáticamente con nueva información;
- no se presenta como deuda fiscal definitiva.

Una Obligación fiscal confirmada:

- es reconocida por una persona/proceso autorizado;
- tiene importe y vencimiento definidos;
- genera saldo por pagar hasta su cancelación.

## R-TAX-002 — El IVA de una Venta no cobrada puede seguir siendo exposición fiscal potencial

La ausencia de Cobro no implica que el IVA sea irrelevante.

ControlPyme debe evitar el supuesto simplista “solo reservo IVA cuando cobro”.

## R-TAX-003 — El IVA de facturas emitidas constituye la base primaria del estimador de débito fiscal

Para el MVP:

`IVA débito estimado del período = suma de IVA de Facturas emitidas consideradas válidas`

Esto es un estimador operativo, no una declaración fiscal.

## R-TAX-004 — Ventas confirmadas aún no facturadas muestran IVA potencial separado

El IVA estimado de Ventas pendientes de facturación debe mostrarse como exposición potencial futura, no mezclarse silenciosamente con IVA ya documentado por facturas emitidas.

## R-TAX-005 — El IVA crédito estimado requiere evidencia fiscal de compra

Para descontar IVA de compras en el estimador:

- debe existir Factura recibida válida;
- el IVA debe estar identificado;
- debe estar marcado como computable según la configuración/revisión aplicable.

Un simple Gasto estimado sin documento no genera automáticamente crédito fiscal.

## R-TAX-006 — Estimación operativa inicial de IVA neto

Para un período:

`IVA neto estimado = IVA débito estimado - IVA crédito estimado`

Si el resultado es positivo, puede contribuir a dinero a reservar.

Si es negativo, se muestra como saldo estimado a favor; no crea caja.

## R-TAX-007 — IVA potencial pendiente de facturar se informa aparte

Puede existir simultáneamente:

- IVA neto estimado documentado;
- IVA potencial de Ventas pendientes de facturar.

La UI futura deberá distinguirlos.

## R-TAX-008 — Confirmar una Obligación fiscal congela una deuda concreta

Una vez reconocida una Obligación fiscal:

`Saldo fiscal pendiente = importe obligación - pagos asignados`

## R-TAX-009 — Pagar impuestos reduce caja, no el gasto operativo de ese momento por duplicación

El Pago fiscal cancela una obligación existente y reduce caja.

La definición contable de gasto fiscal queda fuera del alcance del MVP.

## R-TAX-010 — ControlPyme debe advertir el carácter estimado

Los importes fiscales calculados automáticamente deben etiquetarse claramente como estimaciones y no como asesoramiento o liquidación fiscal definitiva.

---

# 15. Retiros de socios

## R-PARTNER-001 — Un Retiro confirmado representa salida real de caja

Al confirmarse:

- reduce una Cuenta financiera;
- aumenta el total de retiros del socio/período;
- no aumenta Gasto operativo;
- no crea cuenta por pagar a proveedor.

## R-PARTNER-002 — Un Retiro no se clasifica como Gasto para cerrar conciliación

Si aparece una transferencia a un socio, debe poder conciliarse como Retiro sin inventar una categoría de gasto.

## R-PARTNER-003 — Retiros planificados quedan fuera de la obligación confirmada

El MVP inicial trata el Retiro como hecho monetario realizado.

La planificación sistemática de retiros futuros puede incorporarse al forecast posteriormente si se define como requisito.

---

# 16. Transferencias entre cuentas

## R-TRF-001 — Una Transferencia mueve dinero, no genera resultado económico

Para una transferencia de 1.000.000 de Banco A a Banco B:

Banco A: `-1.000.000`  
Banco B: `+1.000.000`

Caja consolidada: `0`

## R-TRF-002 — La Transferencia debe explicar ambos lados

Una Transferencia completa se representa conceptualmente mediante:

- un Movimiento saliente;
- un Movimiento entrante;
- una relación común de Transferencia.

## R-TRF-003 — Una transferencia parcialmente conciliada no debe aparentar ingreso o gasto

Si solo se ha importado uno de los lados, debe identificarse como posible transferencia pendiente de conciliación cuando exista evidencia suficiente.

## R-TRF-004 — Las comisiones bancarias de una transferencia son otra realidad económica

Ejemplo:

Se transfieren 1.000.000 y el banco cobra 2.500.

Transferencia interna: efecto consolidado 0.  
Comisión bancaria: salida económica/monetaria adicional de 2.500.

No se debe ocultar la comisión dentro del importe transferido.

---

# 17. Movimientos de caja y cuentas financieras

## R-CASH-001 — Solo Movimientos de caja confirmados modifican saldos

Venta, Factura, Gasto, Comisión u Obligación fiscal no cambian directamente una Cuenta financiera.

## R-CASH-002 — Saldo de una Cuenta financiera

A una fecha de corte:

`Saldo = saldo inicial + entradas confirmadas - salidas confirmadas`

## R-CASH-003 — Caja total consolidada

`Caja total = suma de saldos de Cuentas financieras incluidas en caja`

## R-CASH-004 — Un movimiento importado confirmado por la fuente financiera afecta caja aunque esté sin clasificar

La clasificación explica el movimiento; no determina si el dinero existe.

## R-CASH-005 — Un movimiento meramente propuesto por IA no afecta caja

Si la fuente todavía no confirma la realidad monetaria y solo existe una interpretación/propuesta, no debe modificar saldos.

## R-CASH-006 — Conciliar no crea dinero adicional

Cuando un Movimiento de caja se relaciona con Cobro, Pago, Retiro o Transferencia:

`Efecto monetario nuevo por conciliación = 0`

La conciliación explica una realidad ya registrada.

## R-CASH-007 — El saldo inicial es una realidad monetaria auditada

Al iniciar una Cuenta financiera se puede establecer un saldo inicial con:

- fecha;
- importe;
- procedencia;
- usuario/origen.

No debe confundirse con ingreso del período.

## R-CASH-008 — Corregir saldo requiere un ajuste monetario explícito

No se permite modificar el saldo de una cuenta como campo arbitrario.

Toda diferencia debe explicarse mediante un ajuste auditable y su motivo.

---

# 18. Anticipos y saldos no imputados

Este documento incorpora un refinamiento respecto de CPY-BASE-02.

## R-ADV-001 — Cobro no imputado = saldo a favor/anticipo de cliente

Si un cliente entrega dinero antes de que pueda asignarse a una Venta:

- aumenta caja;
- no reduce una Venta inexistente;
- queda como importe no imputado del cliente.

## R-ADV-002 — Pago no imputado = anticipo/saldo a favor frente a proveedor u obligación

Si la empresa paga antes de poder identificar la obligación:

- reduce caja;
- no reduce una cuenta por pagar específica;
- queda pendiente de imputación.

## R-ADV-003 — Los anticipos son posiciones derivadas, no ingresos/gastos adicionales

Su existencia deriva del importe monetario real menos sus asignaciones.

## R-ADV-004 — Asignar posteriormente un anticipo no vuelve a mover caja

La asignación posterior solo modifica qué obligación se considera cancelada.

---

# 19. Asignaciones

## R-ALLOC-001 — Toda asignación tiene importe positivo y explícito

No existe una relación parcial implícita.

## R-ALLOC-002 — La suma asignada no puede superar el origen disponible

Ejemplos:

- una Factura no puede asignar más neto del que contiene;
- un Cobro no puede asignar más dinero del recibido;
- un Pago no puede asignar más dinero del pagado.

## R-ALLOC-003 — La asignación no puede superar el saldo de destino salvo flujo de excepción

El sistema ordinario debe impedir sobreaplicaciones.

## R-ALLOC-004 — La eliminación/corrección de asignaciones debe ser auditable

Cambiar a qué Venta/Gasto se aplicó un Cobro/Pago altera posiciones financieras derivadas y debe conservar historial.

## R-ALLOC-005 — Una asignación no modifica por sí sola caja

Caja ya fue modificada por el Movimiento real.

La asignación modifica:

- cuentas por cobrar;
- cuentas por pagar;
- comisión generada cuando aplique;
- estado de conciliación.

---

# 20. Fechas y corte temporal

## R-DATE-001 — Los KPIs deben evaluarse a una fecha de corte

Todo dashboard o reporte financiero debe tener implícita o explícitamente una fecha de corte.

## R-DATE-002 — Venta se atribuye por fecha económica

El KPI “vendido en período” usa fecha económica de Venta.

## R-DATE-003 — Facturación se atribuye por fecha de emisión

El KPI “facturado en período” usa fecha de emisión de Factura.

## R-DATE-004 — Cobros se atribuyen por fecha de cobro

El KPI monetario “cobrado en período” usa la fecha efectiva de Cobro/Movimiento.

## R-DATE-005 — Gastos se atribuyen por fecha económica

El KPI “gasto del período” usa fecha económica del Gasto confirmado.

## R-DATE-006 — Pagos se atribuyen por fecha efectiva de salida

El KPI “pagado en período” usa fecha de Pago/Movimiento.

## R-DATE-007 — Vencimientos se evalúan con saldo a la fecha de corte

No basta comparar fechas; debe existir saldo pendiente a esa fecha.

---

# 21. Métricas y no doble contabilización

## R-KPI-001 — “Vendido” y “facturado” se muestran netos por defecto

Para análisis comercial:

- Vendido = neto de Ventas confirmadas del período.
- Facturado = neto de Facturas emitidas/porciones asignadas del período.

IVA y total deben estar disponibles como detalle.

## R-KPI-002 — “Por cobrar” se muestra como importe monetario total

`Por cobrar = total exigible - cobros asignados`

Incluye IVA porque representa dinero que debe entrar.

## R-KPI-003 — “Cobrado” debe distinguir lectura comercial y lectura de caja

ControlPyme puede mostrar:

- **Cobrado efectivo:** dinero total recibido;
- **Neto de ventas cobrado:** componente económico neto de Cobros asignados.

La UI no debe comparar silenciosamente “Vendido neto” contra “Cobrado bruto” como si fueran magnitudes equivalentes.

## R-KPI-004 — “Gasto” y “Por pagar” no son necesariamente la misma magnitud

- Gasto económico: neto/importe económico reconocido.
- Por pagar: total monetario pendiente de salida.

## R-KPI-005 — Facturación no se suma a Ventas para calcular ingresos

`Ingresos comerciales ≠ Ventas + Facturas`

La Factura documenta la Venta.

## R-KPI-006 — Cobros no se suman a Ventas para calcular vendido

Cobro es realización monetaria, no un segundo hecho económico.

## R-KPI-007 — Pagos no se suman al Gasto para calcular costes

Pago liquida una obligación; no crea otro Gasto.

## R-KPI-008 — Transferencias internas se excluyen de ingresos y egresos operativos

Sí afectan saldos individuales de cuentas, no caja consolidada ni resultado operativo.

## R-KPI-009 — Retiros se muestran separados de Gastos

Pueden formar parte de salidas de caja, pero no de gasto operativo.

## R-KPI-010 — Comisiones e impuestos deben evitar doble inclusión

Si una vista los presenta como categorías específicas de compromisos, el total general debe dejar claro si están incluidos para no sumarlos dos veces.

---

# 22. Matriz de efectos financieros

| Evento confirmado | Ventas | Facturación | CxC | Gastos | CxP | Caja | Comisión | Impuestos |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Venta | + neto | 0 | + total | 0 | 0 | 0 | potencial | IVA potencial |
| Factura emitida asignada | 0 | + neto | 0 | 0 | 0 | 0 | 0 | IVA débito estimado |
| Cobro asignado | 0 | 0 | - asignado | 0 | 0 | + total cobro | + según neto cobrado | 0 directo |
| Cobro no imputado | 0 | 0 | 0 | 0 | 0 | + | 0 | 0 |
| Gasto confirmado | 0 | 0 | 0 | + económico | + total | 0 | 0 | posible exposición |
| Factura recibida asignada | 0 | 0 | 0 | 0 | 0 | 0 | 0 | posible IVA crédito |
| Pago asignado | 0 | 0 | 0 | 0 | - asignado | - total pago | según obligación cancelada | según obligación cancelada |
| Pago no imputado | 0 | 0 | 0 | 0 | 0 | - | 0 | 0 |
| Ocurrencia recurrente esperada | 0 | 0 | 0 | estimado/forecast | no confirmada | 0 | 0 | 0 |
| Comisión generada | 0 | 0 | 0 | separada | + obligación comisión | 0 | + | 0 |
| Pago de comisión | 0 | 0 | 0 | 0 | - comisión | - | - pendiente | 0 |
| Obligación fiscal confirmada | 0 | 0 | 0 | 0 | + obligación fiscal | 0 | 0 | + confirmada |
| Pago fiscal | 0 | 0 | 0 | 0 | - obligación fiscal | - | 0 | - pendiente |
| Retiro de socio | 0 | 0 | 0 | 0 | 0 | - | 0 | 0 |
| Transferencia interna | 0 | 0 | 0 | 0 | 0 | 0 consolidado | 0 | 0 |
| Movimiento bancario sin clasificar | 0 | 0 | 0 | 0 | 0 | +/- | 0 | 0 |
| Documento cargado | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

---

# 23. Invariantes financieras obligatorias

## INV-FIN-001 — Caja no cambia sin realidad monetaria

No existe flujo válido en el que una Venta, Factura o Gasto modifique directamente caja.

## INV-FIN-002 — Una realidad monetaria se cuenta una sola vez

Cobro/Pago manual y movimiento bancario equivalente deben converger sobre el mismo efecto monetario.

## INV-FIN-003 — Factura no duplica hecho económico

Factura emitida no crea segunda Venta.

Factura recibida no crea segundo Gasto cuando la obligación ya existe.

## INV-FIN-004 — CxC y CxP son derivadas

Nunca se suman como hechos adicionales a las operaciones que las originan.

## INV-FIN-005 — Total asignado nunca supera importe disponible

Aplica a Facturas, Cobros y Pagos.

## INV-FIN-006 — Saldo ordinario no queda negativo

Una asignación normal no puede producir:

- Venta sobrecobrada;
- Gasto sobrepagado;
- Comisión sobrepagada;
- Obligación fiscal sobrepagada.

Los excedentes se tratan como importes no imputados o mediante flujos explícitos.

## INV-FIN-007 — Comisión total no supera comisión máxima de Venta

Sin ajustes/reversos especiales:

`Comisión generada acumulada <= redondear(neto Venta × porcentaje)`

## INV-FIN-008 — Comisión final cierra exactamente al 100% de cobro

Al quedar completamente cobrada una Venta:

`Comisión generada acumulada = comisión máxima`

## INV-FIN-009 — Transferencias internas tienen efecto consolidado cero

Excepto cargos/comisiones externas registrados separadamente.

## INV-FIN-010 — Estimaciones no se convierten silenciosamente en hechos

Gasto recurrente previsto, IVA estimado o propuesta IA no deben alterar posiciones confirmadas sin una transición explícita.

## INV-FIN-011 — Toda cifra debe ser explicable

El sistema debe poder reconstruir la contribución de operaciones identificables a:

- ventas;
- facturación;
- cuentas por cobrar;
- cuentas por pagar;
- comisiones;
- impuestos;
- caja.

## INV-FIN-012 — Una corrección material conserva trazabilidad

No se elimina el contexto histórico necesario para explicar por qué una cifra cambió.

---

# 24. Ejemplos verificables

## EJ-FIN-001 — Venta sin factura ni cobro

Venta:

- Neto: 330.000
- IVA 21%: 69.300
- Total: 399.300

Resultado:

- Vendido neto: +330.000
- Pendiente de facturar neto: 330.000
- Por cobrar: 399.300
- Caja: 0
- Comisión generada: 0

---

## EJ-FIN-002 — Facturación completa sin cobro

Sobre EJ-FIN-001 se carga una Factura:

- Neto: 330.000
- IVA: 69.300
- Total: 399.300
- Asignada completamente a la Venta

Resultado acumulado:

- Vendido neto: 330.000
- Facturado neto: 330.000
- Pendiente de facturar: 0
- Por cobrar: 399.300
- Caja: 0
- Comisión: 0
- IVA de factura: participa del estimador fiscal

---

## EJ-FIN-003 — Cobro parcial con comisión 10%

Venta:

- Neto: 330.000
- IVA: 69.300
- Total: 399.300
- Comisión: 10%

Cobro asignado: 199.650 (50%)

Cálculos:

`P = 199.650 / 399.300 = 0,50`

`Neto cobrado acumulado = 330.000 × 0,50 = 165.000`

`Comisión acumulada = 165.000 × 10% = 16.500`

Resultado:

- Caja: +199.650
- Por cobrar restante: 199.650
- Neto cobrado: 165.000
- Comisión generada: 16.500

---

## EJ-FIN-004 — Cobro final

Segundo Cobro: 199.650

Resultado acumulado:

- Caja recibida: 399.300
- Saldo por cobrar: 0
- Neto cobrado acumulado: 330.000
- Comisión acumulada: 33.000
- Venta: cobrada
- Comisión pendiente: 33.000 hasta su Pago

---

## EJ-FIN-005 — Cobro mayor al saldo pendiente

Saldo pendiente de Venta: 100.000

Cliente transfiere: 120.000

Asignación:

- 100.000 a Venta
- 20.000 no imputados

Resultado:

- Caja: +120.000
- CxC Venta: 0
- Saldo a favor/anticipo cliente: 20.000
- Comisión solo sobre la porción de Venta efectivamente cobrada

---

## EJ-FIN-006 — Movimiento bancario importado antes de identificar Venta

Banco informa entrada: 250.000

Resultado inicial:

- Caja: +250.000
- CxC: sin cambio
- Comisión: 0
- Movimiento: sin clasificar

Posteriormente se identifica como Cobro de Cliente A y se asigna 250.000 a una Venta.

Resultado posterior:

- Caja: sigue +250.000, no +500.000
- CxC: -250.000
- Comisión: se genera según la Venta asignada

---

## EJ-FIN-007 — Gasto conocido antes de factura

Gasto:

- Proveedor: Gestoría
- Neto: 200.000
- Total exigible: 200.000
- Vencimiento: 10/09

Resultado:

- Gasto económico: +200.000
- Por pagar: 200.000
- Caja: 0

Al pagarlo:

- Por pagar: 0
- Caja: -200.000

---

## EJ-FIN-008 — Gasto recurrente estimado distinto del definitivo

Ocurrencia prevista:

- Electricidad: 150.000

Antes de confirmación:

- Forecast: -150.000
- CxP confirmada: 0

Llega obligación definitiva:

- Total: 168.420

Después:

- Forecast usa -168.420 para esa ocurrencia
- CxP confirmada: 168.420
- La estimación anterior no vuelve a restarse
- Desviación histórica: +18.420

---

## EJ-FIN-009 — Pago anticipado a proveedor

Transferencia saliente: 300.000

Todavía no existe factura/gasto identificable.

Resultado:

- Caja: -300.000
- CxP específica: sin cambio
- Pago/anticipo no imputado: 300.000

Después se registra un Gasto de 250.000 y se asigna esa porción:

- CxP del Gasto: 0
- Pago no imputado restante: 50.000
- Caja: sin nuevo movimiento

---

## EJ-FIN-010 — Transferencia interna

Banco A antes: 5.000.000  
Banco B antes: 1.000.000

Transferencia: 2.000.000 de A a B.

Después:

- Banco A: 3.000.000
- Banco B: 3.000.000
- Caja consolidada antes: 6.000.000
- Caja consolidada después: 6.000.000
- Ingreso operativo: 0
- Gasto operativo: 0

---

## EJ-FIN-011 — Facturación parcial

Venta:

- Neto: 1.000.000
- IVA: 210.000
- Total: 1.210.000

Factura A:

- Neto asignado: 400.000

Factura B:

- Neto asignado: 350.000

Resultado:

- Vendido: 1.000.000
- Facturado neto: 750.000
- Pendiente de facturar: 250.000
- Estado: parcialmente facturada

Ninguna de las Facturas modifica por sí misma caja.

---

## EJ-FIN-012 — Pago de comisión

Comisión pendiente de vendedor: 50.000

Pago: 30.000

Resultado:

- Caja: -30.000
- Comisión pagada: 30.000
- Comisión pendiente: 20.000
- Venta y Cobros originales: sin modificación

---

# 25. Decisiones financieras incorporadas en esta etapa

## D-FIN-001 — Métricas económicas netas; posiciones monetarias brutas

**Decisión:** ventas/gastos se analizan económicamente sin IVA cuando está identificado; cuentas por cobrar/pagar y caja utilizan el total monetario.

**Razón:** evita tratar impuestos trasladados como ingreso propio y mantiene correcta la realidad de caja.

**Consecuencia:** la UX debe etiquetar claramente neto, IVA y total.

---

## D-FIN-002 — Comisión congelada con la Venta

**Decisión:** el porcentaje aplicable se captura al confirmar la Venta.

**Alternativa:** usar el porcentaje vigente al momento de cada Cobro.

**Razón:** la Venta debe conservar las condiciones comerciales bajo las que fue originada.

**Riesgo:** si el negocio realmente pacta comisión según la tasa vigente al cobro, esta regla deberá parametrizarse en una versión futura.

---

## D-FIN-003 — Parciales calculados acumulativamente

**Decisión:** neto cobrado y comisión se calculan mediante objetivo acumulado menos valor previamente reconocido.

**Razón:** evita acumulación de errores de redondeo.

---

## D-FIN-004 — Cobros/Pagos reales pueden quedar sin imputar

**Decisión:** la existencia del dinero no depende de poder identificar inmediatamente la operación económica.

**Razón:** permite reflejar la caja real sin inventar conciliaciones.

**Consecuencia:** se incorporan posiciones derivadas de anticipos/saldos no imputados.

---

## D-FIN-005 — IVA estimado primario basado en documentación fiscal

**Decisión:** el estimador principal utiliza Facturas emitidas y Facturas recibidas computables; el IVA de Ventas aún no facturadas se muestra separadamente como potencial.

**Razón:** ControlPyme no debe presentar una estimación comercial como si fuera obligación fiscal documentada.

**Consecuencia:** el dashboard fiscal tendrá diferentes niveles de certeza.

---

## D-FIN-006 — Vencimientos en días calendario para MVP

**Decisión:** un plazo “30 días” significa 30 días calendario desde la fecha económica si no existe vencimiento explícito.

**Razón:** regla determinista simple y explicable.

---

## D-FIN-007 — Facturación medida sobre base neta

**Decisión:** el estado de facturación de una Venta se calcula sobre el neto económico asignado.

**Razón:** permite separar avance comercial de variaciones/redondeos fiscales.

---

# 26. Refinamientos al modelo conceptual CPY-BASE-02

No se reemplaza ninguna decisión previa, pero se precisan dos posiciones derivadas:

### Anticipo / saldo a favor de cliente

Derivado de Cobros confirmados no imputados total o parcialmente.

No es una nueva Venta ni ingreso adicional.

### Anticipo / saldo a favor frente a proveedor

Derivado de Pagos confirmados no imputados total o parcialmente.

No es un nuevo Gasto.

Estas posiciones deberán incorporarse al vocabulario oficial en la siguiente revisión consolidada de la baseline.

---

# 27. Temas deliberadamente pospuestos

CPY-BASE-03 no cierra todavía:

- notas de crédito;
- devoluciones de clientes;
- reembolsos;
- chargebacks;
- anulaciones;
- ventas incobrables;
- quitas;
- descuentos posteriores;
- pagos en exceso que deban devolverse;
- retenciones/percepciones;
- múltiples tasas impositivas en la misma operación;
- intereses y mora;
- tolerancias exactas de conciliación;
- diferencias bancarias;
- reversión de comisiones;
- cierre fiscal real;
- caja comprometida exacta;
- caja libre exacta;
- probabilidades y horizonte de forecast.

Se resolverán principalmente en:

- CPY-BASE-04 — Estados y transiciones;
- CPY-BASE-05 — Flujos end-to-end;
- CPY-BASE-06 — Excepciones y edge cases;
- CPY-BASE-07 — Caja, conciliación y forecast.

---

# 28. Criterio de cierre de la etapa

Esta etapa se considera cerrada cuando la implementación futura pueda convertir las reglas anteriores en tests deterministas sin necesitar decidir:

- si una Factura genera una nueva Venta;
- cuándo cambia caja;
- cómo se calcula un saldo pendiente;
- cómo funciona un parcial;
- cuándo nace una comisión;
- qué ocurre con dinero no imputado;
- cómo se evita duplicar movimientos;
- cómo se separan neto, IVA y total;
- qué impacto tiene una transferencia interna.

El siguiente documento será **CPY-BASE-04 — Estados y transiciones**.

<!-- END CPY-BASE-03 v0.1 -->


---

## FUENTE CPY-BASE-04 v0.1

**Archivo original:** `04_estados_y_transiciones_v0.1.md`

<!-- BEGIN CPY-BASE-04 v0.1 -->

# ControlPyme AI — Estados y transiciones

**Documento:** CPY-BASE-04  
**Versión:** 0.1  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-08-31  
**Dependencias:** CPY-BASE-01, CPY-BASE-02, CPY-BASE-03

---

# 1. Objetivo

Definir formalmente los estados funcionales de ControlPyme AI y las condiciones que producen cada transición, sin definir todavía base de datos, enums de código, APIs ni arquitectura técnica.

El propósito es que:

- ningún usuario pueda “marcar” manualmente una realidad financiera que no se desprenda de hechos;
- una operación pueda expresar varias dimensiones simultáneas;
- las acciones disponibles sean predecibles;
- dashboard, filtros, badges y alertas tengan semántica consistente;
- los estados puedan convertirse posteriormente en tests deterministas.

---

# 2. Principio principal: no existe un único `status`

## ST-GEN-001 — Los estados financieros son multidimensionales

Una misma operación puede tener simultáneamente estados diferentes en dimensiones independientes.

Ejemplo de Venta:

- ciclo de vida: **confirmada**;
- facturación: **facturada**;
- cobro: **parcialmente cobrada**;
- vencimiento: **vencida**;
- conciliación documental: **sin diferencias**.

No debe comprimirse esa realidad en un único valor como:

`status = "facturada_parcialmente_cobrada_vencida"`

## ST-GEN-002 — Cada dimensión responde una pregunta concreta

Ejemplos:

- ¿La operación forma parte de la verdad financiera?
- ¿Está documentada?
- ¿Está cobrada/pagada?
- ¿Está vencida?
- ¿Está conciliada?
- ¿Está completamente imputada?
- ¿Requiere revisión?

## ST-GEN-003 — Los estados derivados no son editables

Los estados derivados de importes, fechas, asignaciones o relaciones se recalculan automáticamente.

El usuario ejecuta acciones como:

- confirmar;
- registrar Cobro;
- asignar importe;
- cargar Factura;
- conciliar;
- registrar Pago.

El usuario no ejecuta acciones como:

- “marcar como cobrada”;
- “marcar como pagada”;
- “marcar como facturada”;
- “marcar como vencida”.

## ST-GEN-004 — Propuesta y hecho confirmado son objetos conceptualmente distintos

Antes de la confirmación, la interpretación automática o captura incompleta pertenece a una Propuesta de IA/borrador operativo.

Una Venta oficial, Gasto oficial, Cobro oficial o Pago oficial nace cuando se confirma conforme a las reglas del dominio.

## ST-GEN-005 — Los estados históricos no se reescriben silenciosamente

Cuando una corrección material cambia relaciones o importes, el historial debe permitir reconstruir:

- estado anterior;
- acción que produjo el cambio;
- estado posterior;
- usuario/canal;
- fecha.

El mecanismo exacto de anulaciones y reversos se completa en CPY-BASE-06.

---

# 3. Tipos de estado

ControlPyme utilizará conceptualmente cuatro clases de estado.

## 3.1 Estado de vida

Indica si un concepto operativo está vigente dentro de la verdad financiera.

Ejemplos:

- confirmada;
- activa;
- inactiva;
- reemplazada.

## 3.2 Estado financiero derivado

Se calcula a partir de importes y asignaciones.

Ejemplos:

- pendiente de cobro;
- parcialmente cobrada;
- cobrada;
- pendiente de pago;
- pagada.

## 3.3 Estado temporal

Se calcula a partir de fecha de corte, vencimiento y saldo.

Ejemplos:

- a vencer;
- vence hoy;
- vencida.

## 3.4 Estado de procesamiento o conciliación

Representa trabajo operativo alrededor del hecho.

Ejemplos:

- sin imputar;
- parcialmente imputado;
- imputado;
- pendiente de conciliación;
- conciliado;
- requiere revisión.

---

# 4. Venta

La Venta oficial nace confirmada. Una interpretación previa pertenece a una Propuesta.

## 4.1 Dimensión de vida de Venta

### Estados

- **Confirmada**
- **Anulada/Revertida — reservado**

### ST-SAL-001 — Estado inicial oficial

Toda Venta que forma parte de la verdad financiera comienza como **Confirmada**.

### ST-SAL-002 — Anulación no es un cambio trivial de estado

La transición:

`Confirmada → Anulada/Revertida`

queda reservada hasta definir en CPY-BASE-06:

- facturas existentes;
- cobros existentes;
- comisiones generadas;
- devoluciones;
- trazabilidad;
- efectos fiscales.

Hasta entonces, “anular” no debe implementarse como un simple cambio de bandera.

---

## 4.2 Dimensión de facturación de Venta

Se deriva de:

`neto facturado asignado / neto Venta`

### Estados

- **No facturada**
- **Parcialmente facturada**
- **Facturada**

### ST-SAL-003 — No facturada

Condición:

`neto facturado asignado = 0`

### ST-SAL-004 — Parcialmente facturada

Condición:

`0 < neto facturado asignado < neto Venta`

### ST-SAL-005 — Facturada

Condición:

`neto facturado asignado = neto Venta`, dentro de tolerancia válida.

### Transiciones ordinarias

```text
No facturada
      ↓ asignar Factura
Parcialmente facturada
      ↓ completar asignación
Facturada
```

Una corrección de asignaciones puede producir transiciones en sentido inverso, pero debe ser auditada.

---

## 4.3 Dimensión de diferencias de facturación

El progreso de facturación y la existencia de una discrepancia son conceptos distintos.

### Estados

- **Sin diferencia detectada**
- **Con diferencia pendiente**

### ST-SAL-006 — Una diferencia no sustituye el estado de facturación

Una Venta puede ser:

- parcialmente facturada + con diferencia;
- facturada + con diferencia pendiente de resolución.

Esto refina el estado “Con diferencia” definido en CPY-BASE-03: funcionalmente debe mostrarse como una alerta superpuesta al grado de facturación, no como sustituto de este.

---

## 4.4 Dimensión de cobro de Venta

Se deriva de:

`Cobros asignados / total exigible`

### Estados

- **Pendiente de cobro**
- **Parcialmente cobrada**
- **Cobrada**

### ST-SAL-007 — Pendiente de cobro

Condición:

`Cobros asignados = 0 AND saldo por cobrar > 0`

### ST-SAL-008 — Parcialmente cobrada

Condición:

`0 < Cobros asignados < total exigible`

### ST-SAL-009 — Cobrada

Condición:

`saldo por cobrar = 0`, dentro de tolerancia.

### Transiciones ordinarias

```text
Pendiente de cobro
       ↓ Cobro asignado
Parcialmente cobrada
       ↓ completar saldo
Cobrada
```

---

## 4.5 Dimensión de vencimiento de Venta

Solo se evalúa sobre saldo pendiente.

### Estados

- **Sin vencimiento definido**
- **A vencer**
- **Vence hoy**
- **Vencida**
- **Saldada / no aplica**

### ST-SAL-010 — Sin vencimiento definido

Condición:

`saldo > 0 AND fecha de vencimiento inexistente`

Debe considerarse una situación que puede requerir revisión, no equivaler a “no vencida para siempre”.

### ST-SAL-011 — A vencer

Condición:

`saldo > 0 AND vencimiento > fecha de corte`

### ST-SAL-012 — Vence hoy

Condición:

`saldo > 0 AND vencimiento = fecha de corte`

### ST-SAL-013 — Vencida

Condición:

`saldo > 0 AND vencimiento < fecha de corte`

### ST-SAL-014 — Saldada / no aplica

Condición:

`saldo = 0`

Una Venta completamente cobrada deja de participar en vencimientos operativos aunque su fecha de vencimiento histórica continúe disponible.

---

# 5. Factura

La dirección **emitida/recibida** es un tipo de Factura, no un estado.

La extracción previa a confirmación pertenece a Documento + Propuesta IA.

## 5.1 Dimensión de vida

### Estados

- **Registrada**
- **Invalidada/Reemplazada — reservado**

### ST-INV-001

Una Factura pasa a ser oficial cuando sus datos mínimos han sido confirmados y queda **Registrada**.

### ST-INV-002

Invalidaciones, notas de crédito y reemplazos se definirán en CPY-BASE-06. No se implementarán mediante borrado silencioso.

---

## 5.2 Dimensión de asignación documental

Se calcula respecto del importe utilizable de la Factura.

### Estados

- **Sin asignar**
- **Parcialmente asignada**
- **Asignada**

### ST-INV-003 — Sin asignar

`importe asignado = 0`

### ST-INV-004 — Parcialmente asignada

`0 < importe asignado < importe utilizable`

### ST-INV-005 — Asignada

`importe asignado = importe utilizable`, dentro de tolerancia.

---

## 5.3 Dimensión de discrepancia

### Estados

- **Sin diferencia**
- **Con diferencia pendiente**

Una Factura puede estar parcialmente/asignada y simultáneamente tener una diferencia detectada.

### ST-INV-006

Una Factura con diferencia pendiente no debe considerarse conciliada automáticamente aunque exista una coincidencia probable.

---

# 6. Cobro

Una Propuesta de Cobro no afecta caja.

Un Cobro oficial confirmado representa dinero real.

## 6.1 Dimensión de vida

### Estados

- **Confirmado**
- **Revertido — reservado**

### ST-COL-001

Un Cobro oficial nace **Confirmado** y debe corresponder a una realidad monetaria única.

### ST-COL-002

Reversiones, devoluciones y chargebacks quedan para CPY-BASE-06.

---

## 6.2 Dimensión de identificación

### Estados

- **Sin identificar**
- **Identificado parcialmente**
- **Identificado**

### ST-COL-003 — Sin identificar

Se conoce la entrada monetaria, pero todavía no existe información suficiente para asociarla con cliente/origen comercial confiable.

### ST-COL-004 — Identificado parcialmente

Existe contraparte o contexto probable, pero falta completar la atribución necesaria para su imputación.

### ST-COL-005 — Identificado

Existe identificación suficiente para operar asignaciones según permisos y reglas.

---

## 6.3 Dimensión de imputación

### Estados

- **Sin imputar**
- **Parcialmente imputado**
- **Imputado**

### ST-COL-006 — Sin imputar

`Suma asignaciones = 0`

Todo el Cobro constituye saldo a favor/anticipo pendiente de imputación.

### ST-COL-007 — Parcialmente imputado

`0 < suma asignaciones < importe Cobro`

### ST-COL-008 — Imputado

`Suma asignaciones = importe Cobro`

### Transiciones

```text
Sin imputar
    ↓ asignación
Parcialmente imputado
    ↓ completar asignación
Imputado
```

Corregir asignaciones puede revertir el progreso, siempre con auditoría.

---

# 7. Gasto

El Gasto oficial representa una obligación económica confirmada.

## 7.1 Dimensión de vida

### Estados

- **Confirmado**
- **Anulado/Revertido — reservado**

La anulación se completa en CPY-BASE-06.

---

## 7.2 Dimensión documental

Indica cuánto del Gasto está respaldado/asignado a Facturas o documentos estructurados relevantes.

### Estados

- **Sin documentar**
- **Parcialmente documentado**
- **Documentado**

### ST-EXP-001 — Sin documentar

`importe documentado asignado = 0`

### ST-EXP-002 — Parcialmente documentado

`0 < importe documentado < importe económico relevante`

### ST-EXP-003 — Documentado

La documentación asignada cubre el importe correspondiente dentro de tolerancia.

### Dimensión adicional de discrepancia

- **Sin diferencia**
- **Con diferencia pendiente**

Al igual que en Ventas, una diferencia no sustituye el grado de documentación.

---

## 7.3 Dimensión de pago

### Estados

- **Pendiente de pago**
- **Parcialmente pagado**
- **Pagado**

### ST-EXP-004 — Pendiente

`Pagos asignados = 0 AND saldo > 0`

### ST-EXP-005 — Parcialmente pagado

`0 < Pagos asignados < total obligación`

### ST-EXP-006 — Pagado

`saldo por pagar = 0`, dentro de tolerancia.

---

## 7.4 Dimensión de vencimiento

### Estados

- **Sin vencimiento definido**
- **A vencer**
- **Vence hoy**
- **Vencido**
- **Saldado / no aplica**

Usa las mismas reglas temporales que Venta, aplicadas al saldo por pagar.

---

# 8. Pago

## 8.1 Dimensión de vida

### Estados

- **Confirmado**
- **Revertido — reservado**

Un Pago confirmado ya redujo caja.

---

## 8.2 Dimensión de imputación

### Estados

- **Sin imputar**
- **Parcialmente imputado**
- **Imputado**

### ST-PAY-001

`Sin imputar` cuando ninguna parte del Pago ha sido asignada a obligaciones.

### ST-PAY-002

`Parcialmente imputado` cuando existe saldo de Pago no aplicado.

### ST-PAY-003

`Imputado` cuando el 100% del Pago está asignado.

La parte no imputada representa anticipo/saldo a favor y no debe inventar un Gasto.

---

# 9. Gasto recurrente

Debe distinguirse la **regla recurrente** de cada **ocurrencia prevista**.

## 9.1 Estado de la regla recurrente

### Estados

- **Activa**
- **Inactiva**

### ST-RECUR-001 — Activa

Genera ocurrencias futuras esperadas según su frecuencia y configuración.

### ST-RECUR-002 — Inactiva

No genera nuevas ocurrencias futuras.

Las ocurrencias ya materializadas o históricas no desaparecen.

---

## 9.2 Estado de una ocurrencia prevista

La ocurrencia prevista es una proyección, no un Gasto confirmado.

### Estados

- **Prevista**
- **Requiere revisión**
- **Materializada**
- **Omitida**

### ST-RECUR-003 — Prevista

Existe una obligación esperada futura y su fecha todavía no requiere revisión.

### ST-RECUR-004 — Requiere revisión

La fecha esperada llegó o pasó sin que la ocurrencia haya sido convertida en Gasto ni marcada justificadamente como omitida.

No se convierte automáticamente en Gasto.

### ST-RECUR-005 — Materializada

La ocurrencia prevista quedó vinculada a un Gasto confirmado.

Desde ese momento, el forecast usa el Gasto real y evita volver a contar la previsión.

### ST-RECUR-006 — Omitida

Un usuario autorizado confirmó que esa ocurrencia concreta no generará obligación.

La omisión:

- debe quedar auditada;
- no borra el patrón recurrente;
- afecta solamente esa ocurrencia;
- evita que continúe contaminando el forecast.

---

# 10. Comisión de venta

Una “comisión potencial” es una proyección y no una Comisión generada oficial.

## 10.1 Dimensión de generación

Una Comisión oficial existe únicamente después de que un Cobro asignado la genera.

Por tanto, su estado inicial financiero es **Generada/Pendiente de pago**.

## 10.2 Dimensión de pago

### Estados

- **Pendiente de pago**
- **Parcialmente pagada**
- **Pagada**

### ST-COM-001 — Pendiente

`Pagos asignados = 0 AND comisión generada > 0`

### ST-COM-002 — Parcialmente pagada

`0 < pagos asignados < comisión generada`

### ST-COM-003 — Pagada

`saldo comisión = 0`

### ST-COM-004 — Reversión reservada

La reversión por devolución, chargeback o anulación se define en CPY-BASE-06. No se implementa creando una comisión negativa sin semántica explícita.

---

# 11. Obligación fiscal

Una estimación fiscal no comparte estado con una Obligación fiscal confirmada.

## 11.1 Estado de vida

### Estados

- **Confirmada**
- **Reemplazada/Ajustada — reservado**

El tratamiento de rectificaciones se completa posteriormente.

## 11.2 Estado de pago

### Estados

- **Pendiente**
- **Parcialmente pagada**
- **Pagada**

Se deriva del saldo de la obligación.

## 11.3 Estado de vencimiento

### Estados

- **Sin vencimiento definido**
- **A vencer**
- **Vence hoy**
- **Vencida**
- **Saldada / no aplica**

### ST-TAX-001

Una obligación fiscal puede estar simultáneamente:

- confirmada;
- parcialmente pagada;
- vencida.

---

# 12. Retiro de socio

Un Retiro confirmado es un hecho monetario realizado.

### Estado de vida

- **Confirmado**
- **Revertido — reservado**

### ST-WITH-001

No existe estado “pendiente de pago” para un Retiro del MVP: si aún no salió el dinero, no es un Retiro confirmado.

La planificación futura de retiros, si se incorpora, será otro concepto de previsión.

---

# 13. Cuenta financiera

## Estados

- **Activa**
- **Inactiva**

### ST-ACC-001 — Activa

Puede recibir nuevos movimientos operativos.

### ST-ACC-002 — Inactiva

No debe utilizarse para nuevas operaciones ordinarias.

### ST-ACC-003 — Inactivar no elimina el saldo histórico

Una Cuenta inactiva:

- conserva todos sus Movimientos;
- conserva su saldo derivado;
- continúa siendo explicable.

Si mantiene saldo, ese saldo no desaparece de la caja únicamente por haberla marcado inactiva.

### ST-ACC-004 — La actividad y la inclusión en caja no son lo mismo

El estado Activa/Inactiva indica capacidad operativa, no autoriza a eliminar saldos del consolidado.

La política exacta sobre cuentas excluidas de caja se definirá en CPY-BASE-07 si fuera necesaria.

---

# 14. Movimiento de caja

Una Propuesta no es Movimiento oficial. Un Movimiento oficial representa dinero real.

## 14.1 Estado de vida monetaria

### Estado

- **Confirmado**

Los reversos/ajustes se modelarán explícitamente posteriormente; un Movimiento histórico no debe desaparecer.

---

## 14.2 Estado de clasificación

### Estados

- **Sin clasificar**
- **Clasificado**

### ST-CASH-001 — Sin clasificar

Se conoce la realidad monetaria, pero todavía no se determinó qué hecho la explica.

Ejemplos:

- Cobro;
- Pago;
- Retiro;
- Transferencia;
- Ajuste.

### ST-CASH-002 — Clasificado

Existe una relación confirmada con el hecho monetario que explica el Movimiento.

Clasificar no vuelve a afectar caja.

---

## 14.3 Estado de conciliación monetaria

Esta dimensión responde si una realidad monetaria creada por un canal fue contrastada con una evidencia monetaria independiente cuando corresponde.

### Estados

- **No aplica**
- **Pendiente de conciliación**
- **Conciliado**
- **Con diferencia**

### ST-CASH-003 — No aplica

Ejemplo: efectivo registrado directamente cuando no existe una segunda fuente externa esperada.

### ST-CASH-004 — Pendiente de conciliación

Existe una realidad monetaria manual o importada que todavía debe vincularse con su contraparte/evidencia esperada.

### ST-CASH-005 — Conciliado

Se confirmó que ambas referencias representan la misma realidad monetaria.

### ST-CASH-006 — Con diferencia

Hay discrepancia de importe, fecha, cuenta u otra propiedad material que impide cerrar automáticamente la conciliación.

---

# 15. Transferencia entre cuentas propias

## Estado de conciliación de lados

### Estados

- **Parcial**
- **Completa**
- **Con diferencia**

### ST-TRF-001 — Parcial

Solo uno de los Movimientos esperados está confirmado/vinculado.

### ST-TRF-002 — Completa

Están identificados:

- Movimiento saliente;
- Movimiento entrante;

y los importes son compatibles según las reglas aplicables.

### ST-TRF-003 — Con diferencia

Los dos lados existen pero hay una discrepancia que requiere explicación.

Las comisiones bancarias deben tratarse como otra realidad, no convertir automáticamente la Transferencia en desequilibrada.

---

# 16. Documento

Documento y hecho financiero permanecen separados.

## 16.1 Estado de procesamiento

### Estados

- **Recibido**
- **Procesando**
- **Procesado**
- **Error de procesamiento**

### ST-DOC-001 — Recibido

El artefacto existe y está almacenado, pero su procesamiento automático todavía no finalizó.

### ST-DOC-002 — Procesando

OCR/clasificación/extracción están en curso.

### ST-DOC-003 — Procesado

Finalizó el procesamiento técnico. Esto no significa que la interpretación sea verdad financiera.

### ST-DOC-004 — Error de procesamiento

El archivo existe, pero el procesamiento automático falló o no pudo obtener una interpretación útil.

El usuario debe poder continuar mediante revisión/carga manual.

---

## 16.2 Estado de vinculación

### Estados

- **Sin vincular**
- **Parcialmente vinculado**
- **Vinculado**

### ST-DOC-005

Un Documento procesado puede seguir **Sin vincular** a cualquier operación financiera.

### ST-DOC-006

Vincular un Documento no crea automáticamente Venta, Gasto, Cobro o Pago.

---

# 17. Evidencia

La Evidencia no necesita una máquina de estados financiera propia en el MVP.

Su condición relevante es la existencia de vínculos auditables con los hechos que respalda.

### ST-EVD-001

Eliminar una evidencia material asociada a operaciones confirmadas no debe hacer desaparecer la trazabilidad; la política de retención se definirá en CPY-BASE-12.

---

# 18. Conciliación

La Conciliación sí requiere ciclo de vida explícito.

## Estados

- **Propuesta**
- **Confirmada**
- **Rechazada**
- **Reemplazada — reservado para correcciones**

### ST-RECNC-001 — Propuesta

Existe una relación sugerida por IA, regla determinista o usuario, pero todavía no modifica posiciones oficiales.

### ST-RECNC-002 — Confirmada

Un usuario autorizado confirmó la relación.

Cuando corresponda, la confirmación puede crear/activar Asignaciones.

### ST-RECNC-003 — Rechazada

La propuesta fue revisada y considerada incorrecta.

Debe conservarse el rechazo para evitar repetir propuestas equivalentes sin contexto.

### ST-RECNC-004 — Reemplazada

Una Conciliación previamente confirmada fue corregida mediante un nuevo acto auditable.

El mecanismo financiero exacto de sustitución se completa en CPY-BASE-06.

### Transiciones

```text
Propuesta ── confirmar ──> Confirmada
    │
    └── rechazar ────────> Rechazada

Confirmada ── corrección auditada ──> Reemplazada
                                      + nueva conciliación
```

---

# 19. Asignación

Las Asignaciones son cuantitativas y afectan posiciones derivadas.

## Estados conceptuales

- **Activa**
- **Reemplazada/Revertida — reservado**

### ST-ALLOC-001 — Activa

Su importe participa en los cálculos de saldo correspondientes.

### ST-ALLOC-002 — No se edita silenciosamente

Modificar importe u objetivo de una Asignación requiere una corrección auditable.

### ST-ALLOC-003 — Una asignación revertida deja de participar en saldos futuros

La reversión debe preservar su existencia histórica.

El mecanismo operativo se define en CPY-BASE-06.

---

# 20. Propuesta de IA

## Estados

- **Pendiente de revisión**
- **Aceptada**
- **Corregida y aceptada**
- **Rechazada**
- **Sustituida**

### ST-AI-001 — Pendiente de revisión

La propuesta no forma parte de la verdad financiera.

### ST-AI-002 — Aceptada

Un usuario autorizado confirma los datos propuestos sin cambios materiales.

La acción puede crear o relacionar el hecho oficial correspondiente.

### ST-AI-003 — Corregida y aceptada

El usuario modifica uno o más datos antes de confirmar.

Deben conservarse:

- propuesta original;
- correcciones;
- resultado final.

### ST-AI-004 — Rechazada

La interpretación no se incorpora al dominio financiero.

### ST-AI-005 — Sustituida

Una nueva propuesta reemplaza operativamente a otra antes de su resolución.

### ST-AI-006 — La aceptación no borra la propuesta

La propuesta permanece como antecedente de auditoría.

---

# 21. Estado de revisión humana

“Requiere revisión” no debe convertirse en un estado universal que reemplace a todos los anteriores.

Debe funcionar como una **señal transversal** derivada de condiciones concretas.

## Puede activarse por

- Factura con diferencia;
- Movimiento sin clasificar;
- Cobro sin imputar;
- Pago sin imputar;
- ocurrencia recurrente vencida sin materializar;
- documento con error;
- propuesta IA pendiente;
- conciliación propuesta;
- operación sin vencimiento cuando debería tenerlo;
- discrepancia de importes;
- potencial duplicado.

## ST-REVIEW-001

Una operación puede conservar su estado financiero y simultáneamente requerir revisión.

Ejemplo:

`Venta = parcialmente cobrada + vencida + requiere revisión por diferencia de factura`

---

# 22. Acciones y estados resultantes

| Acción del usuario/sistema | Objeto afectado | Estado resultante principal |
|---|---|---|
| Confirmar propuesta de Venta | Propuesta + Venta | Propuesta aceptada; Venta confirmada |
| Asignar primera Factura a Venta | Venta/Factura | Venta parcialmente facturada o facturada; Factura parcial/asignada |
| Registrar primer Cobro parcial | Venta/Cobro | Venta parcialmente cobrada; Cobro imputado según asignación |
| Completar último Cobro | Venta | Cobrada |
| Llegar vencimiento con saldo | Venta/Gasto/Tax | Vencida |
| Pagar parcialmente un Gasto | Gasto/Pago | Gasto parcialmente pagado |
| Completar pago de Gasto | Gasto | Pagado |
| Recibir dinero sin conocer origen | CashMovement/Cobro | Caja afectada; sin clasificar/sin imputar |
| Clasificar movimiento existente | CashMovement | Clasificado; caja sin nuevo cambio |
| Conciliar Cobro con movimiento | Reconciliation | Confirmada; caja sin nuevo cambio |
| Confirmar Gasto recurrente real | Occurrence + Gasto | Ocurrencia materializada; Gasto confirmado |
| Omitir ocurrencia recurrente | Occurrence | Omitida |
| Generar comisión por Cobro | Commission | Pendiente de pago |
| Pagar parcialmente comisión | Commission | Parcialmente pagada |
| Pagar completamente comisión | Commission | Pagada |
| Procesar Documento | Document | Procesado |
| Vincular Documento | Document | Parcialmente vinculado/Vinculado |
| Rechazar propuesta IA | AIProposal | Rechazada |

---

# 23. Estados que nunca deben coexistir

Estas combinaciones indican una inconsistencia del dominio.

## INV-STATE-001

Una Venta no puede estar simultáneamente:

- **Cobrada**
- y **Vencida**

porque una Venta cobrada tiene saldo cero.

## INV-STATE-002

Un Gasto no puede estar:

- **Pagado**
- y **Vencido**

por la misma razón.

## INV-STATE-003

Un Cobro no puede estar **Imputado** si:

`Suma asignaciones < importe Cobro`

## INV-STATE-004

Un Pago no puede estar **Imputado** si conserva importe no aplicado.

## INV-STATE-005

Una Factura no puede estar **Asignada** si sus asignaciones no cubren su importe utilizable dentro de tolerancia.

## INV-STATE-006

Una ocurrencia recurrente no puede estar simultáneamente:

- Materializada;
- Omitida.

## INV-STATE-007

Una Propuesta IA aceptada no puede volver a Pendiente de revisión.

Una corrección posterior genera historia adicional; no rebobina silenciosamente la propuesta.

## INV-STATE-008

Una Conciliación Confirmada no puede convertirse directamente en Propuesta.

Una corrección debe dejar rastro de reemplazo.

## INV-STATE-009

Un Movimiento clasificado no puede producir un segundo efecto de caja al vincularse con su operación explicativa.

---

# 24. Recalculo automático de estados

## ST-CALC-001

Los siguientes cambios pueden provocar recalculo inmediato:

- nueva Asignación;
- corrección de Asignación;
- nueva Factura;
- nuevo Cobro;
- nuevo Pago;
- cambio de fecha de corte;
- fecha de vencimiento;
- materialización de gasto recurrente;
- conciliación confirmada.

## ST-CALC-002

Los estados temporales pueden cambiar sin que el usuario modifique la operación.

Ejemplo:

31/08:
`A vencer`

01/09:
`Vencida`

si el vencimiento era 31/08 y sigue existiendo saldo.

Este cambio derivado debe ser explicable por fecha, no requerir un AuditEvent fingiendo que una persona modificó la Venta.

## ST-CALC-003

Un cambio derivado no equivale a cambio de fuente de verdad.

El historial de operaciones permanece intacto; cambió la evaluación a una nueva fecha de corte.

---

# 25. Reglas de presentación de estados

Estas reglas condicionarán la UX posterior.

## ST-UX-001 — No mostrar un solo badge cuando se pierda información relevante

Ejemplo recomendado para Venta:

- `Facturada`
- `Parcialmente cobrada`
- `Vencida`

en dimensiones visibles separadas.

## ST-UX-002 — Prioridad visual de alertas

Una discrepancia o vencimiento puede destacarse visualmente, pero no debe ocultar el resto de estados.

## ST-UX-003 — Diferenciar hechos de tareas

- “Vencida” describe una realidad.
- “Requiere revisión” describe trabajo operativo.
- “Propuesta IA pendiente” describe una tarea.

No deben mezclarse como si fueran el mismo tipo de estado.

## ST-UX-004 — Estados terminales no significan ocultos

Pagada, Cobrada, Vinculado o Rechazada continúan accesibles para historial y auditoría.

---

# 26. Ejemplos de evolución

## EJ-STATE-001 — Venta normal completa

1. Propuesta IA: `Pendiente de revisión`.
2. Usuario confirma.
3. Venta:
   - Confirmada
   - No facturada
   - Pendiente de cobro
   - A vencer
4. Se asigna Factura completa:
   - Facturada
   - Pendiente de cobro
5. Se recibe Cobro parcial:
   - Facturada
   - Parcialmente cobrada
6. Pasa vencimiento con saldo:
   - Facturada
   - Parcialmente cobrada
   - Vencida
7. Se cobra saldo:
   - Facturada
   - Cobrada
   - Saldada/no aplica vencimiento

---

## EJ-STATE-002 — Cobro antes de identificar Venta

1. Movimiento bancario confirmado:
   - Sin clasificar
   - Caja ya actualizada
2. Se reconoce como Cobro:
   - Cobro confirmado
   - Sin imputar
3. Se identifica Cliente:
   - Identificado
   - Sin imputar
4. Se asigna parte a Venta:
   - Parcialmente imputado
5. Se asigna resto:
   - Imputado

La caja solo cambió en el paso 1.

---

## EJ-STATE-003 — Gasto recurrente

1. Regla recurrente: Activa.
2. Ocurrencia septiembre: Prevista.
3. Llega su fecha sin confirmación: Requiere revisión.
4. Se registra Gasto definitivo: Materializada.
5. Gasto:
   - Confirmado
   - Pendiente de pago
   - A vencer
6. Pago parcial:
   - Parcialmente pagado
7. Pago final:
   - Pagado
   - Saldado/no aplica vencimiento

---

## EJ-STATE-004 — Factura con diferencia

Venta neta: 500.000.

Factura recibida para asignar: 510.000.

Resultado:

Venta:
- No facturada/parcialmente facturada según asignación permitida;
- Con diferencia pendiente.

Factura:
- Sin asignar o parcialmente asignada;
- Con diferencia pendiente.

No debe forzarse estado “Facturada” para quitar la alerta.

---

# 27. Decisiones de esta etapa

## D-STATE-001 — Estados multidimensionales

**Problema:** un único estado no puede representar facturación, cobro, vencimiento y conciliación simultáneamente.

**Decisión:** cada dimensión se calcula por separado.

**Consecuencia:** UI, filtros y backend futuro deberán soportar varias dimensiones de estado.

---

## D-STATE-002 — Propuesta fuera del ciclo oficial de hechos

**Problema:** incluir “borrador” dentro de Venta/Gasto/Cobro mezcla preverdad con verdad financiera.

**Decisión:** la preverdad pertenece a AIProposal/borrador operativo; los hechos oficiales comienzan confirmados.

**Consecuencia:** confirmar una propuesta crea o confirma un objeto de dominio distinto y conserva el antecedente.

---

## D-STATE-003 — Vencimiento es estado temporal derivado

**Decisión:** no se almacena conceptualmente como una decisión humana.

**Consecuencia:** puede cambiar con la fecha de corte sin alterar el hecho original.

---

## D-STATE-004 — Diferencias son alertas ortogonales

**Decisión:** “Con diferencia” no reemplaza el grado de facturación/documentación/asignación.

**Razón:** una operación puede tener avance parcial y, al mismo tiempo, una discrepancia.

---

## D-STATE-005 — Ocurrencia recurrente puede omitirse explícitamente

**Problema:** una previsión que nunca se materializa permanecería indefinidamente en revisión/forecast.

**Decisión:** permitir estado Omitida por acción humana autorizada y auditada.

**Consecuencia:** el patrón recurrente continúa; solo esa ocurrencia deja de afectar previsión.

---

## D-STATE-006 — No existe Retiro “pendiente”

**Decisión:** en MVP un Retiro representa dinero efectivamente salido.

**Razón:** mantener separación entre planificación y movimiento real.

---

## D-STATE-007 — Cuenta inactiva conserva saldo e historia

**Decisión:** inactividad controla nuevas operaciones, no borra dinero ni movimientos.

---

## D-STATE-008 — Correcciones reemplazan, no rebobinan silenciosamente

**Decisión:** Propuestas, Conciliaciones y Asignaciones confirmadas no vuelven simplemente a estados anteriores.

**Consecuencia:** las correcciones posteriores deben quedar representadas como sustitución/reversión auditada.

---

# 28. Estados reservados pendientes de CPY-BASE-06

Los siguientes conceptos aparecen deliberadamente como reservados:

- Venta anulada/revertida;
- Factura invalidada/reemplazada;
- Cobro revertido;
- Gasto anulado/revertido;
- Pago revertido;
- Comisión revertida/ajustada;
- Obligación fiscal ajustada;
- Retiro revertido;
- Asignación revertida;
- Conciliación reemplazada;
- Movimiento monetario corregido.

CPY-BASE-04 define que **no pueden resolverse mediante borrado o cambio trivial de estado**.

CPY-BASE-06 definirá:

- cuándo se permiten;
- qué hechos compensatorios requieren;
- cómo afectan saldos;
- cómo afectan comisiones e impuestos;
- qué permisos necesitan.

---

# 29. Temas que pasan al siguiente bloque

Este documento no define todavía la secuencia detallada de pantallas o conversaciones.

CPY-BASE-05 deberá recorrer casos completos como:

- Venta WhatsApp → confirmación → Factura → Cobros parciales → Comisión → Pago;
- Factura recibida antes de Gasto;
- Gasto recurrente → obligación definitiva → Pago;
- Movimiento bancario sin clasificar → conciliación;
- Cobro anticipado → Venta posterior → imputación;
- Pago anticipado → Gasto posterior;
- Transferencia entre cuentas;
- Obligación fiscal → Pago.

Cada flujo deberá indicar:

- actor;
- canal;
- precondiciones;
- acciones;
- estados antes/después;
- hechos creados;
- efectos financieros;
- evidencias;
- puntos de confirmación;
- excepciones derivadas.

---

# 30. Criterio de cierre

CPY-BASE-04 se considera cerrado para baseline inicial cuando puede responder de forma determinista:

1. qué estados puede mostrar cada operación;
2. qué dimensiones son independientes;
3. qué estados se calculan;
4. qué acciones producen transiciones;
5. qué estados nunca pueden coexistir;
6. cuándo una operación requiere revisión;
7. por qué “confirmada”, “facturada”, “cobrada” y “vencida” no pertenecen a una sola máquina lineal;
8. qué transiciones quedan deliberadamente reservadas para el catálogo de excepciones.

El siguiente documento es **CPY-BASE-05 — Flujos end-to-end**.

<!-- END CPY-BASE-04 v0.1 -->


---

## FUENTE CPY-BASE-05 v0.1

**Archivo original:** `05_flujos_end_to_end_v0.1.md`

<!-- BEGIN CPY-BASE-05 v0.1 -->

# ControlPyme AI — Flujos end-to-end

**Documento:** CPY-BASE-05  
**Versión:** 0.1  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-08-31  
**Dependencias:** CPY-BASE-01, CPY-BASE-02, CPY-BASE-03, CPY-BASE-04

---

# 1. Objetivo

Definir cómo se recorren de punta a punta las operaciones principales de ControlPyme AI desde la perspectiva del usuario y del dominio, sin entrar todavía en pantallas concretas, componentes visuales, APIs ni arquitectura técnica.

Cada flujo especifica:

- actor principal;
- canal;
- precondiciones;
- entrada;
- pasos;
- confirmaciones;
- hechos creados;
- estados resultantes;
- efectos financieros;
- evidencia y auditoría;
- puntos de revisión;
- resultado final esperado.

El propósito es eliminar ambigüedad antes de diseñar UX y arquitectura.

---

# 2. Principios transversales

## D-FLOW-001 — Mismo dominio, distintos canales

Una operación capturada por:

- web;
- WhatsApp;
- importación;
- revisión de documento;

debe terminar aplicando las mismas reglas de dominio.

El canal cambia la experiencia de captura, no la verdad financiera.

## D-FLOW-002 — Confirmar no significa necesariamente mover dinero

Confirmar una Venta o Gasto crea un hecho económico.

Confirmar un Cobro, Pago, Retiro o Movimiento monetario sí afecta caja.

## D-FLOW-003 — La IA propone antes de incorporar hechos relevantes

Cuando la entrada proviene de lenguaje libre, OCR o clasificación automática:

1. la IA interpreta;
2. crea una Propuesta;
3. el usuario autorizado revisa;
4. se confirma o corrige;
5. el dominio valida;
6. se crea el hecho oficial.

## D-FLOW-004 — Una realidad monetaria puede existir antes de su explicación

Si un banco o fuente confiable confirma una entrada/salida, la caja se actualiza aunque:

- no se conozca el cliente;
- no se conozca la Venta;
- no se conozca el proveedor;
- no se conozca el Gasto.

La explicación se completa después mediante clasificación, conciliación e imputación.

## D-FLOW-005 — La imputación tardía no vuelve a mover caja

Cuando dinero ya registrado se asigna posteriormente a una Venta, Gasto, Comisión u Obligación fiscal:

- cambia la posición pendiente;
- puede generar Comisión;
- no crea un segundo Movimiento de caja.

## D-FLOW-006 — Toda operación debe terminar en una situación explicable

Un flujo puede terminar:

- completamente resuelto;
- parcialmente resuelto;
- pendiente de revisión.

Pero nunca debe terminar en un estado aparentemente “cerrado” si todavía existe una discrepancia material.

---

# 3. Convención de los flujos

Cada flujo usa esta estructura:

- **ID**
- **Objetivo**
- **Actor**
- **Canal**
- **Precondiciones**
- **Entrada**
- **Pasos**
- **Confirmaciones**
- **Hechos/relaciones creados**
- **Estados**
- **Efecto financiero**
- **Auditoría/evidencia**
- **Resultado esperado**

---

# 4. FLW-SAL-001 — Registrar Venta por WhatsApp

## Objetivo

Permitir que un Vendedor registre rápidamente una Venta en lenguaje libre sin acceder a la web.

## Actor

Vendedor.

## Canal

WhatsApp.

## Precondiciones

- Vendedor identificado y autorizado.
- Empresa activa.
- Moneda base configurada.
- Regla de comisión del Vendedor disponible.

## Entrada de ejemplo

> Juan Pérez, 330000 + IVA, publicidad nuevo centro shopping + Carlos Paz, 30 días.

## Pasos

1. El mensaje entra al sistema con identidad del remitente y timestamp.
2. Se conserva el mensaje original como Evidencia.
3. La IA interpreta:
   - Cliente;
   - Vendedor;
   - descripción;
   - neto;
   - IVA;
   - total;
   - fecha económica;
   - plazo/vencimiento.
4. Se crea una Propuesta IA.
5. El sistema devuelve una representación estructurada para revisión.
6. El Vendedor confirma o corrige.
7. El dominio valida:
   - importes;
   - moneda;
   - relación neto/IVA/total;
   - vendedor;
   - vencimiento;
   - permisos.
8. Se crea la Venta confirmada.
9. Se fija la regla de comisión aplicable a esa Venta.
10. Se calculan posiciones derivadas:
    - pendiente de facturar;
    - pendiente de cobrar;
    - vencimiento.

## Confirmaciones

La creación oficial de la Venta requiere confirmación explícita en el MVP.

## Hechos/relaciones creados

- Evidence del mensaje;
- AIProposal;
- Sale;
- AuditEvent(s).

No se crea:

- Invoice;
- Collection;
- CashMovement;
- SalesCommission ganada.

## Estados resultantes

Venta:

- Confirmada;
- No facturada;
- Pendiente de cobro;
- A vencer / Sin vencimiento definido.

Propuesta:

- Aceptada o Corregida y aceptada.

## Efecto financiero

- Vendido neto: aumenta.
- CxC: aumenta por el total.
- Caja: no cambia.
- Comisión ganada: 0.
- IVA: potencial si aún no existe Factura emitida.

## Auditoría/evidencia

Debe conservarse:

- texto original;
- propuesta de IA;
- correcciones;
- usuario;
- canal WhatsApp;
- timestamps;
- Venta resultante.

## Resultado esperado

La Venta aparece inmediatamente en la verdad financiera y en los pendientes de:

- facturación;
- cobro.

---

# 5. FLW-SAL-002 — Registrar Venta manualmente por web

## Objetivo

Crear una Venta directamente mediante formulario estructurado.

## Actor

Administrador u Operador autorizado.

## Canal

Web.

## Precondiciones

Las mismas reglas financieras que FLW-SAL-001.

## Pasos

1. Usuario inicia “Nueva Venta”.
2. Completa datos estructurados.
3. El sistema valida consistencia.
4. El usuario confirma.
5. Se crea la Venta oficial.
6. Se calculan posiciones derivadas.

## Diferencia con WhatsApp

No es necesaria una Propuesta IA si los datos fueron ingresados directamente y no hubo interpretación automática.

## Resultado esperado

El resultado de dominio debe ser equivalente al de una Venta confirmada desde WhatsApp.

---

# 6. FLW-INV-001 — Cargar Factura emitida y conciliar con una Venta

## Objetivo

Documentar una Venta existente mediante una Factura emitida externamente.

## Actor

Administrador u Operador administrativo.

## Canal

Web o WhatsApp con archivo adjunto.

## Precondiciones

- Existe una Venta confirmada.
- La Factura fue emitida externamente.
- El documento está disponible.

## Pasos

1. El usuario carga/envía el Documento.
2. Se almacena el artefacto original.
3. El Documento pasa:
   - Recibido;
   - Procesando;
   - Procesado.
4. OCR/IA extraen:
   - número;
   - fecha de emisión;
   - cliente;
   - neto;
   - IVA;
   - total;
   - otros identificadores.
5. Se crea una Propuesta IA de Factura estructurada.
6. El usuario confirma o corrige.
7. Se registra la Factura.
8. El sistema busca Ventas candidatas.
9. Se genera una propuesta de Conciliación.
10. El usuario confirma la relación y el importe asignado.
11. Se crean:
    - Reconciliation confirmada;
    - Allocation de Factura a Venta.
12. Se recalcula estado de facturación de la Venta.

## Confirmaciones

Hay dos validaciones conceptuales separadas:

1. confirmar los datos de la Factura;
2. confirmar a qué Venta y por qué importe se asigna.

Pueden resolverse en una experiencia compacta, pero no son la misma decisión de dominio.

## Hechos/relaciones creados

- Document;
- Evidence;
- AIProposal;
- Invoice;
- Reconciliation;
- Allocation;
- AuditEvent.

## Estados resultantes

Documento:

- Procesado;
- Vinculado.

Factura:

- Registrada;
- Asignada o Parcialmente asignada;
- Sin diferencia o Con diferencia.

Venta:

- Parcialmente facturada o Facturada;
- estado de Cobro sin cambio.

## Efecto financiero

- Vendido: sin cambio.
- Facturado: aumenta por el neto asignado.
- CxC: sin cambio.
- Caja: sin cambio.
- Estimador fiscal: puede cambiar por IVA documentado.

## Resultado esperado

La Venta queda documentada total o parcialmente sin crear un segundo ingreso económico.

---

# 7. FLW-INV-002 — Facturación parcial con varias Facturas

## Objetivo

Soportar una Venta documentada mediante más de una Factura.

## Actor

Administrador u Operador.

## Precondiciones

Venta confirmada con neto pendiente de facturar.

## Pasos

1. Se registra Factura A.
2. Se asigna una parte del neto de Venta.
3. Venta pasa a Parcialmente facturada.
4. Más adelante se registra Factura B.
5. Se asigna una nueva porción.
6. Si la suma asignada completa el neto:
   - Venta pasa a Facturada.
7. Si queda remanente:
   - sigue Parcialmente facturada.

## Reglas críticas

- No puede sobreasignarse la Venta.
- No puede sobreasignarse cada Factura.
- Las diferencias se muestran como alerta, no se fuerzan.

## Efecto financiero

Solo afecta avance de facturación e IVA documentado.

No modifica caja ni CxC.

---

# 8. FLW-COL-001 — Registrar Cobro parcial sobre una Venta conocida

## Objetivo

Registrar dinero recibido y cancelar parcialmente una Venta.

## Actor

Administrador u Operador autorizado.

## Canal

Web; eventualmente WhatsApp con permisos apropiados.

## Precondiciones

- Venta confirmada.
- Saldo por cobrar > 0.
- Cuenta financiera identificada.
- Importe y fecha de cobro conocidos.

## Pasos

1. Usuario selecciona o identifica la Venta.
2. Informa:
   - importe;
   - fecha efectiva;
   - cuenta financiera;
   - referencia/evidencia.
3. Sistema valida:
   - importe positivo;
   - saldo pendiente;
   - no duplicación conocida.
4. Usuario confirma.
5. Se crea Cobro confirmado.
6. Se crea o reutiliza el Movimiento de caja entrante.
7. Se crea Allocation del Cobro a la Venta.
8. Se recalcula:
   - saldo CxC;
   - estado de Cobro;
   - vencimiento;
   - neto cobrado acumulado.
9. Se genera incremento de Comisión según regla acumulativa.
10. Se actualiza saldo pendiente de Comisión del Vendedor.

## Hechos/relaciones creados

- Collection;
- CashMovement o vínculo con CashMovement existente;
- Allocation;
- SalesCommission/incremento trazable;
- AuditEvent;
- Evidence opcional.

## Estados

Venta:

- Parcialmente cobrada, salvo que el Cobro complete saldo.

Cobro:

- Confirmado;
- Identificado;
- Imputado.

Comisión:

- Pendiente de pago por el importe generado.

## Efecto financiero

- Caja: + importe Cobro.
- CxC: - importe asignado.
- Comisión: + importe generado.
- Vendido: sin cambio.
- Facturado: sin cambio.

---

# 9. FLW-COL-002 — Cobro final de una Venta

## Objetivo

Cancelar el saldo remanente de una Venta.

## Pasos

Sigue FLW-COL-001.

Cuando:

`saldo por cobrar = 0`

la Venta pasa a:

- Cobrada;
- Saldada/no aplica vencimiento.

La comisión acumulada debe cerrar exactamente contra:

`neto Venta × porcentaje congelado`

## Resultado esperado

- CxC de la Venta = 0.
- Caja refleja suma real de Cobros.
- Comisión total generada es trazable a los Cobros parciales.
- No se crea ningún Movimiento adicional por el mero cambio de estado.

---

# 10. FLW-CASH-001 — Movimiento bancario entrante antes de conocer la Venta

## Objetivo

Mantener caja real aunque todavía no se sepa qué operación explica el dinero.

## Actor

Administrador/Operador o proceso de importación.

## Canal

Importación bancaria / archivo / integración futura.

## Precondiciones

Fuente monetaria confiable.

## Pasos

1. Se importa entrada bancaria.
2. Se valida idempotencia de la importación.
3. Se crea CashMovement confirmado.
4. La Cuenta financiera actualiza su saldo derivado.
5. Movimiento queda:
   - Sin clasificar;
   - Pendiente de conciliación.
6. Sistema intenta identificar:
   - cliente;
   - referencia;
   - Venta candidata.
7. IA/reglas pueden crear una Propuesta de Conciliación.
8. Usuario revisa.
9. Si confirma que es Cobro:
   - se crea o formaliza Collection usando ese mismo Movimiento;
   - se identifica cliente;
   - se crean Allocations a Venta(s).
10. Se recalculan CxC y comisiones.

## Regla crítica

Caja cambia en el paso 3.

No vuelve a cambiar en los pasos 8-10.

## Resultado esperado

La empresa ve el dinero desde que realmente existe, aunque la explicación financiera se complete después.

---

# 11. FLW-COL-003 — Cobro anticipado / saldo a favor del cliente

## Objetivo

Registrar dinero recibido antes de poder asignarlo a una Venta concreta.

## Precondiciones

Entrada monetaria confirmada.

## Pasos

1. Se registra/importa Cobro.
2. Se identifica el cliente si es posible.
3. No existe Venta adecuada o no se quiere forzar una asignación.
4. Cobro queda:
   - Confirmado;
   - Identificado o parcialmente identificado;
   - Sin imputar.
5. Caja aumenta.
6. Se deriva saldo a favor/anticipo del cliente.
7. Posteriormente se confirma una Venta.
8. Usuario selecciona “Aplicar saldo a favor”.
9. Se crea Allocation del Cobro existente a la Venta.
10. Se reduce CxC.
11. Se genera Comisión por la parte recién imputada.
12. Caja no cambia nuevamente.

## Resultado esperado

Se representa correctamente la secuencia:

`dinero primero → Venta después`

sin inventar ventas tempranas ni duplicar caja.

---

# 12. FLW-EXP-001 — Registrar Gasto conocido antes de recibir Factura

## Objetivo

Reconocer una obligación futura aunque todavía no exista documento.

## Actor

Administrador u Operador.

## Canal

Web o WhatsApp.

## Entrada de ejemplo

> Gestoría agosto, $200.000, vence 10/09.

## Pasos

1. Entrada manual o lenguaje libre.
2. Si es lenguaje libre:
   - se crea AIProposal;
   - se revisa.
3. Usuario confirma.
4. Se crea Gasto:
   - proveedor;
   - categoría;
   - importe;
   - fecha económica;
   - vencimiento.
5. Se calcula CxP.
6. Forecast incorpora el egreso esperado.
7. Gasto queda Sin documentar.
8. Más adelante puede seguir FLW-EXP-002 para asociar Factura.

## Efecto financiero

- Gasto económico: aumenta.
- CxP: aumenta.
- Caja: sin cambio.

## Resultado esperado

La empresa conoce que debe dinero antes de pagarlo y antes de recibir la Factura.

---

# 13. FLW-EXP-002 — Cargar Factura recibida para Gasto existente

## Objetivo

Documentar una obligación que ya estaba registrada.

## Pasos

1. Se carga Documento.
2. OCR/IA extraen Factura recibida.
3. Usuario confirma datos.
4. Se registra Invoice recibida.
5. Sistema propone Gasto candidato.
6. Usuario confirma Conciliación.
7. Se crea Allocation de Factura a Gasto.
8. Gasto cambia:
   - Sin documentar → Parcialmente documentado / Documentado.
9. IVA crédito estimado puede actualizarse si la Factura es válida y computable.

## Regla crítica

No se crea un segundo Gasto.

## Efecto financiero

- Gasto: sin cambio.
- CxP: sin cambio.
- Caja: sin cambio.
- IVA estimado: puede cambiar.

---

# 14. FLW-EXP-003 — Factura recibida antes de existir el Gasto

## Objetivo

Soportar el orden inverso: documento primero, hecho económico después.

## Pasos

1. Usuario carga Factura recibida.
2. Documento se procesa.
3. Se confirma Invoice.
4. No existe Gasto conciliable.
5. Factura queda:
   - Registrada;
   - Sin asignar;
   - Requiere revisión.
6. Sistema propone:
   - Gasto existente alternativo;
   - o creación de nuevo Gasto.
7. Usuario revisa.
8. Si corresponde crear Gasto:
   - la IA/propuesta precarga sus datos;
   - usuario confirma el Gasto.
9. Se crea Conciliación y Allocation.
10. Factura pasa a Asignada/Parcialmente asignada.
11. Gasto queda documentado según cobertura.

## Regla crítica

La Factura sola no crea silenciosamente una obligación oficial.

---

# 15. FLW-PAY-001 — Pagar parcialmente un Gasto conocido

## Objetivo

Registrar salida real de dinero y reducir parcialmente una obligación.

## Actor

Administrador u Operador.

## Precondiciones

- Gasto confirmado.
- Saldo por pagar > 0.
- Cuenta financiera identificada.

## Pasos

1. Usuario selecciona Gasto.
2. Informa importe, fecha, cuenta y referencia.
3. Confirma.
4. Se crea Payment confirmado.
5. Se crea o reutiliza CashMovement saliente.
6. Se crea Allocation al Gasto.
7. Se recalcula CxP.
8. Gasto pasa a Parcialmente pagado o Pagado.

## Efecto financiero

- Caja: - importe Pago.
- CxP: - importe asignado.
- Gasto económico: sin cambio.

---

# 16. FLW-PAY-002 — Pago bancario antes de conocer obligación

## Objetivo

Reflejar una salida real aunque todavía no esté imputada.

## Pasos

1. Se importa Movimiento saliente.
2. Caja disminuye inmediatamente.
3. Movimiento queda Sin clasificar.
4. Puede formalizarse Payment sin imputación.
5. Pago queda:
   - Confirmado;
   - Sin imputar.
6. Se deriva anticipo/saldo a favor frente a proveedor/tercero si está identificado.
7. Posteriormente se registra Gasto.
8. Usuario asigna parte o todo el Payment existente.
9. CxP se reduce.
10. Caja no cambia de nuevo.

---

# 17. FLW-RECUR-001 — Gasto recurrente previsto → Gasto definitivo → Pago

## Objetivo

Controlar obligaciones conocidas de antemano sin tratarlas prematuramente como gastos reales.

## Actor

Administrador.

## Precondiciones

Regla de gasto recurrente activa.

## Pasos

1. Configuración genera ocurrencia futura.
2. Ocurrencia está Prevista.
3. Forecast incorpora importe esperado.
4. Cuando se conoce el importe definitivo:
   - usuario abre ocurrencia;
   - confirma datos reales.
5. Se crea Gasto confirmado vinculado a la ocurrencia.
6. Ocurrencia pasa a Materializada.
7. Forecast reemplaza estimación por obligación real.
8. CxP incorpora total definitivo.
9. Se paga mediante uno o varios Payments.
10. Gasto llega a Pagado.

## Caso de ausencia

Si llega/pasa la fecha esperada y no se confirma Gasto:

- ocurrencia pasa a Requiere revisión;
- no se convierte automáticamente en Gasto.

Si no corresponde ese mes:

- usuario marca Omitida;
- queda auditado;
- forecast deja de contarla.

---

# 18. FLW-COM-001 — Generación y pago de comisiones

## Objetivo

Cerrar el ciclo comercial entre Cobro y obligación frente al Vendedor.

## Actor

Generación: sistema determinista.  
Pago: Administrador/Operador autorizado.

## Precondiciones

Venta con vendedor y porcentaje congelado.

## Pasos de generación

1. Se confirma/imputa Cobro a Venta.
2. Sistema calcula proporción cobrada acumulada.
3. Calcula neto cobrado acumulado.
4. Calcula comisión acumulada objetivo.
5. Determina incremento respecto de lo ya generado.
6. Registra obligación de Comisión trazable al Cobro.

## Estados

Comisión:

- Pendiente de pago.

## Pasos de pago

1. Administrador selecciona una o varias Comisiones pendientes.
2. Informa Payment:
   - importe;
   - fecha;
   - cuenta.
3. Confirma.
4. Se crea/reutiliza CashMovement saliente.
5. Se crean Allocations del Payment a Comisiones.
6. Cada Comisión pasa:
   - Parcialmente pagada;
   - o Pagada.

## Efecto financiero

Generación:

- Caja: sin cambio.
- Comisión pendiente: aumenta.

Pago:

- Caja: disminuye.
- Comisión pendiente: disminuye.

## Regla crítica

Pagar Comisión no altera Venta ni Cobro originales.

---

# 19. FLW-TAX-001 — IVA estimado → obligación fiscal confirmada → Pago

## Objetivo

Separar previsión fiscal de deuda confirmada y su pago.

## Actor

Administrador.

## Pasos de estimación

1. Sistema agrega IVA de Facturas emitidas válidas.
2. Agrega IVA crédito computable de Facturas recibidas válidas.
3. Calcula estimación operativa.
4. Muestra separadamente:
   - IVA documentado estimado;
   - IVA potencial de Ventas pendientes de facturar.

## Confirmación de obligación

5. Cuando existe una liquidación/importe confirmado externamente:
   - Administrador registra Obligación fiscal;
   - importe;
   - período;
   - vencimiento;
   - evidencia.
6. Obligación queda Confirmada y Pendiente.

## Pago

7. Administrador registra/importa Payment fiscal.
8. Se vincula CashMovement saliente.
9. Se asigna Pago a Obligación.
10. Obligación pasa:
    - Parcialmente pagada;
    - o Pagada.

## Efecto financiero

Estimación:

- no cambia caja;
- puede afectar caja comprometida/forecast según CPY-BASE-07.

Obligación confirmada:

- aumenta compromiso confirmado.

Pago:

- disminuye caja;
- reduce saldo fiscal pendiente.

---

# 20. FLW-WITH-001 — Retiro de socio

## Objetivo

Registrar una salida de dinero a un socio sin mezclarla con gasto operativo.

## Actor

Administrador.

## Precondiciones

- Socio existente.
- Cuenta financiera.
- Dinero efectivamente retirado.

## Pasos

1. Usuario selecciona “Registrar retiro de socio”.
2. Indica:
   - socio;
   - importe;
   - fecha;
   - cuenta;
   - evidencia/referencia.
3. Confirma.
4. Se crea PartnerWithdrawal.
5. Se crea/reutiliza CashMovement saliente.
6. Dashboard de Socios incorpora el Retiro.

## Estados

Retiro:

- Confirmado.

## Efecto financiero

- Caja: disminuye.
- Gasto operativo: sin cambio.
- CxP: sin cambio.

---

# 21. FLW-TRF-001 — Transferencia entre cuentas propias

## Objetivo

Mover dinero entre Cuentas financieras sin crear ingreso ni gasto.

## Actor

Administrador/Operador.

## Escenario A — Registro explícito previo

1. Usuario selecciona origen y destino.
2. Informa importe y fecha.
3. Confirma Transferencia.
4. Se crean:
   - Movimiento saliente en origen;
   - Movimiento entrante en destino;
   - AccountTransfer común.
5. Caja consolidada mantiene mismo total.

## Escenario B — Importación bancaria posterior

6. Si luego se importan esos mismos Movimientos:
   - deben conciliarse con los existentes;
   - no duplicarse.

## Escenario C — Aparece primero un solo lado importado

1. Movimiento queda Sin clasificar.
2. Sistema detecta posible transferencia.
3. Se genera Propuesta de Conciliación.
4. Cuando aparece/se identifica el otro lado:
   - se confirma AccountTransfer;
   - ambos movimientos quedan relacionados.
5. Si existe cargo bancario:
   - se registra como otra salida/gasto.

## Efecto financiero

- Cuenta origen: disminuye.
- Cuenta destino: aumenta.
- Caja consolidada: sin cambio.

---

# 22. FLW-CASH-002 — Conciliar movimiento bancario con Cobro/Pago manual existente

## Objetivo

Evitar doble contabilización cuando la operación fue registrada antes de importar el banco.

## Precondiciones

Existe:

- Cobro o Pago manual confirmado;
- CashMovement generado por esa operación;
- posteriormente una línea bancaria importada equivalente.

## Pasos

1. Se importa movimiento externo.
2. Motor de matching detecta posible duplicado/contraparte.
3. Se crea Propuesta de Conciliación.
4. Usuario revisa:
   - importe;
   - fecha;
   - cuenta;
   - referencia;
   - contraparte.
5. Confirma.
6. Reconciliation pasa a Confirmada.
7. La evidencia bancaria se asocia a la misma realidad monetaria.
8. El sistema evita crear efecto monetario adicional.

## Resultado esperado

Antes de conciliar:

`Caja = X`

Después de conciliar:

`Caja = X`

Solo aumenta la certeza y trazabilidad.

---

# 23. FLW-DOC-001 — Documento genérico recibido sin clasificación

## Objetivo

Aceptar evidencia sin exigir al usuario saber de inmediato qué representa.

## Actor

Cualquier usuario autorizado para aportar documentación.

## Canal

Web o WhatsApp.

## Pasos

1. Se recibe archivo.
2. Se almacena como Documento.
3. Pasa a Procesando.
4. IA intenta clasificar:
   - Factura emitida;
   - Factura recibida;
   - comprobante de transferencia;
   - otro.
5. Si existe confianza suficiente para una propuesta:
   - se crea AIProposal.
6. Si no:
   - Documento queda Procesado + Sin vincular;
   - requiere revisión.
7. Usuario puede posteriormente:
   - confirmar clasificación;
   - vincular a operación;
   - rechazar interpretación;
   - cargar datos manualmente.

## Regla crítica

Un Documento procesado no equivale a hecho financiero confirmado.

---

# 24. FLW-RECNC-001 — Conciliación propuesta por IA y confirmada por usuario

## Objetivo

Formalizar el patrón general de conciliación.

## Precondiciones

Existen dos o más elementos candidatos.

## Pasos

1. Motor IA/reglas detecta coincidencia.
2. Calcula confianza y motivos:
   - importe;
   - contraparte;
   - fecha;
   - referencia;
   - documento.
3. Crea Reconciliation en estado Propuesta.
4. UI/WhatsApp presenta la propuesta.
5. Usuario:
   - confirma;
   - corrige asignación;
   - o rechaza.
6. Si confirma:
   - Reconciliation → Confirmada;
   - se crean/activan Allocations;
   - se recalculan posiciones.
7. Si rechaza:
   - Reconciliation → Rechazada;
   - no modifica verdad financiera.

## Regla crítica

La IA no confirma por sí sola una relación financiera relevante en el MVP salvo política futura explícitamente aprobada.

---

# 25. FLW-RECNC-002 — Pago aplicado a varias obligaciones

## Objetivo

Soportar un Payment que cancela varias obligaciones compatibles.

## Ejemplo

Pago total: 500.000

Aplicación:

- Gasto A: 200.000
- Gasto B: 150.000
- Comisión: 100.000
- saldo no imputado: 50.000

## Pasos

1. Payment confirmado reduce caja por 500.000.
2. Usuario distribuye/importes.
3. Se crean Allocations.
4. Cada obligación recalcula saldo.
5. Pago queda Parcialmente imputado por conservar 50.000.
6. El remanente queda como saldo/anticipo correspondiente según contexto.

## Resultado esperado

El sistema puede explicar cada unidad monetaria aplicada sin requerir relación 1:1.

---

# 26. FLW-RECNC-003 — Cobro aplicado a varias Ventas del mismo cliente

## Objetivo

Resolver una transferencia que cubre múltiples Ventas.

## Ejemplo

Cobro: 1.000.000

Aplicación:

- Venta A: 300.000
- Venta B: 500.000
- Venta C: 200.000

## Pasos

1. Cobro confirmado aumenta caja una sola vez.
2. Usuario selecciona cliente.
3. Sistema muestra Ventas pendientes compatibles.
4. Usuario acepta distribución sugerida o la modifica.
5. Se crean Allocations.
6. Cada Venta recalcula:
   - saldo;
   - estado de Cobro;
   - Comisión generada proporcional.
7. Cobro queda Imputado si se aplicó el 100%.

---

# 27. Flujo operativo diario del Administrador

Esta sección no define una pantalla, sino un orden funcional esperado de trabajo.

## Inicio del día

El Administrador debe poder identificar:

- movimientos sin clasificar;
- Cobros/Pagos sin imputar;
- propuestas IA pendientes;
- Facturas sin asignar;
- Ventas vencidas;
- Gastos vencidos;
- ocurrencias recurrentes que requieren revisión;
- Conciliaciones propuestas;
- obligaciones próximas.

## Durante el día

Puede:

- revisar capturas de WhatsApp;
- confirmar propuestas;
- cargar documentos;
- clasificar movimientos;
- conciliar;
- registrar pagos/cobros;
- resolver anticipos;
- actualizar gastos recurrentes;
- registrar obligaciones fiscales/retiros.

## Fin lógico

El sistema no exige que todo quede conciliado diariamente, pero debe mostrar claramente:

- qué está confirmado;
- qué está incompleto;
- qué afecta caja;
- qué afecta obligaciones;
- qué requiere revisión.

---

# 28. Matriz resumida de creación de verdad

| Entrada | Propuesta previa | Hecho oficial resultante | Afecta caja al confirmar |
|---|---|---|---|
| Venta texto libre | Sí | Venta | No |
| Venta formulario | No necesariamente | Venta | No |
| Factura documento | Sí | Factura | No |
| Gasto texto libre | Sí | Gasto | No |
| Gasto formulario | No necesariamente | Gasto | No |
| Cobro informado | Puede | Cobro + Movimiento | Sí |
| Movimiento bancario importado | No si fuente confiable | Movimiento | Sí |
| Pago informado | Puede | Pago + Movimiento | Sí |
| Retiro | No necesariamente | Retiro + Movimiento | Sí |
| Transferencia | No necesariamente | Transferencia + 2 Movimientos | 0 consolidado |
| Estimación IVA | No | Proyección | No |
| Obligación fiscal | No necesariamente | TaxObligation | No |
| Documento genérico | Sí si IA interpreta | Documento | No |

---

# 29. Matriz de confirmaciones humanas del MVP

| Acción | ¿Requiere confirmación humana? | Motivo |
|---|---|---|
| Crear Venta desde texto libre | Sí | IA no es autoridad financiera |
| Crear Gasto desde texto libre | Sí | Ídem |
| Confirmar datos extraídos de Factura | Sí | OCR/IA puede fallar |
| Conciliar Factura con Venta/Gasto | Sí | Afecta posiciones derivadas |
| Registrar Cobro manual | Sí | Afecta caja |
| Registrar Pago manual | Sí | Afecta caja |
| Importar movimiento bancario confirmado | No para existencia monetaria | Fuente monetaria confiable |
| Clasificar movimiento bancario | Sí | Define explicación financiera |
| Imputar Cobro/Pago | Sí | Afecta CxC/CxP/comisiones |
| Materializar Gasto recurrente | Sí | Convierte estimación en hecho |
| Omitir ocurrencia recurrente | Sí | Cambia forecast |
| Crear obligación fiscal confirmada | Sí | Convierte estimación en deuda |
| Registrar Retiro | Sí | Afecta caja y reportes de socios |
| Confirmar conciliación IA | Sí | IA propone, humano confirma |

Las políticas de automatización por confianza podrán evolucionar en CPY-BASE-11, pero el MVP parte de estas garantías.

---

# 30. Invariantes de los flujos

## INV-FLOW-001

Ningún flujo de Factura modifica caja.

## INV-FLOW-002

Ningún flujo de Venta o Gasto confirmado crea automáticamente un Movimiento monetario.

## INV-FLOW-003

Todo Cobro/Pago/Retiro confirmado debe quedar explicado por una única realidad monetaria.

## INV-FLOW-004

Conciliar un Movimiento existente no crea un segundo movimiento.

## INV-FLOW-005

Una Factura recibida no crea un segundo Gasto cuando ya existe obligación.

## INV-FLOW-006

Un Cobro no imputado puede aumentar caja sin reducir CxC.

## INV-FLOW-007

Un Pago no imputado puede reducir caja sin reducir CxP.

## INV-FLOW-008

Solo Cobros imputados a Venta generan Comisión.

## INV-FLOW-009

Una ocurrencia recurrente Materializada no puede seguir restándose como estimación separada.

## INV-FLOW-010

Una transferencia interna nunca se usa para explicar ingreso o gasto operativo.

## INV-FLOW-011

Una Propuesta rechazada no modifica hechos confirmados.

## INV-FLOW-012

Cada flujo debe conservar evidencia suficiente para explicar quién confirmó la operación y desde qué canal.

---

# 31. Decisiones incorporadas en esta etapa

## D-FLOW-007 — Confirmación de Factura y conciliación son decisiones separadas

**Problema:** una Factura puede estar correctamente extraída pero relacionada con la Venta equivocada.

**Decisión:** distinguir conceptualmente:
1. confirmación de datos de Factura;
2. confirmación de relación/asignación.

**Consecuencia:** la UX podrá combinarlas visualmente, pero el dominio debe conservar ambas decisiones.

---

## D-FLOW-008 — Movimiento bancario confiable entra directamente en caja

**Problema:** esperar a clasificar cada movimiento produciría un saldo bancario falso.

**Decisión:** un movimiento confirmado por fuente monetaria confiable afecta caja inmediatamente.

**Consecuencia:** ControlPyme puede mostrar caja correcta aunque existan movimientos sin clasificar.

---

## D-FLOW-009 — La imputación puede ocurrir después de la clasificación

**Decisión:** identificar “esto es un Cobro de Cliente A” no obliga a saber inmediatamente qué Venta(s) cancela.

**Consecuencia:** identificación e imputación permanecen separadas.

---

## D-FLOW-010 — Anticipos se reutilizan

**Decisión:** cuando aparece posteriormente la Venta/Gasto correspondiente, se asigna el Cobro/Pago existente.

**Consecuencia:** no se crea un segundo movimiento ni una “compensación” artificial.

---

## D-FLOW-011 — Ocurrencia recurrente materializada conserva vínculo con previsión

**Decisión:** el Gasto definitivo debe poder rastrearse hasta la previsión recurrente que reemplazó.

**Razón:** permitir análisis previsto vs real y evitar doble forecast.

---

## D-FLOW-012 — El administrador trabaja sobre pendientes explícitos

**Decisión:** el producto debe exponer una cola operativa de elementos que requieren atención.

**No define todavía una pantalla concreta**, pero implica que la futura arquitectura de información debe permitir llegar rápidamente a:

- propuestas;
- diferencias;
- sin clasificar;
- sin imputar;
- vencidos;
- documentos sin vincular;
- ocurrencias recurrentes pendientes.

---

# 32. Casos deliberadamente no cerrados en esta etapa

Los siguientes flujos necesitan CPY-BASE-06 antes de considerarse definidos:

- anular una Venta sin Factura/Cobro;
- anular una Venta ya Facturada;
- anular una Venta ya Cobrado parcialmente;
- nota de crédito;
- devolución a Cliente;
- chargeback;
- devolución de anticipo;
- Gasto incorrecto después de Pago;
- reembolso de proveedor;
- Pago duplicado;
- Cobro duplicado;
- Venta incobrable;
- quita/descuento posterior;
- reversión de Comisión;
- obligación fiscal rectificada;
- transferencia con diferencias;
- movimiento bancario eliminado/revertido por banco;
- corrección material de importes históricos.

Estos casos se tratan en CPY-BASE-06 — Excepciones y casos conflictivos.

---

# 33. Resultado de la etapa

Con CPY-BASE-05 quedan definidos los recorridos normales de punta a punta del producto:

- captura comercial;
- facturación;
- cobros;
- anticipos;
- gastos;
- pagos;
- recurrentes;
- comisiones;
- impuestos;
- retiros;
- transferencias;
- documentos;
- movimientos bancarios;
- conciliaciones.

La siguiente etapa es **CPY-BASE-06 — Excepciones y casos conflictivos**, que debe especificar cómo corregir, revertir, compensar o rechazar situaciones anómalas sin romper la trazabilidad ni duplicar realidad financiera.

<!-- END CPY-BASE-05 v0.1 -->


---

## FUENTE CPY-BASE-06 v0.1

**Archivo original:** `06_excepciones_y_casos_conflictivos_v0.1.md`

<!-- BEGIN CPY-BASE-06 v0.1 -->

# ControlPyme AI — Excepciones y casos conflictivos

**Documento:** CPY-BASE-06  
**Versión:** 0.1  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-08-31  
**Dependencias:** CPY-BASE-01, CPY-BASE-02, CPY-BASE-03, CPY-BASE-04, CPY-BASE-05

---

# 1. Objetivo

Definir cómo ControlPyme AI debe corregir, revertir, compensar o resolver situaciones anómalas sin perder trazabilidad, duplicar realidad financiera ni alterar silenciosamente la historia.

Este documento cierra especialmente:

- política de edición y corrección;
- anulaciones de Ventas y Gastos;
- notas de crédito;
- devoluciones y reembolsos;
- chargebacks y pagos rechazados;
- duplicados;
- ventas incobrables;
- quitas y descuentos posteriores;
- reversión de comisiones;
- correcciones fiscales;
- diferencias bancarias;
- ajustes de caja;
- diferencias de redondeo;
- correcciones de asignaciones y conciliaciones.

No define todavía tablas, eventos técnicos, APIs ni implementación.

---

# 2. Principio rector: corregir no es borrar

## D-EXC-001 — Ningún hecho financiero confirmado se elimina silenciosamente

Una Venta, Gasto, Cobro, Pago, Retiro, Comisión, Obligación fiscal, Movimiento de caja, Factura registrada, Asignación o Conciliación confirmada que haya participado de la verdad financiera debe conservar su existencia histórica.

La corrección puede:

- modificar su versión vigente de forma auditada cuando sea seguro;
- reemplazar una relación;
- generar un ajuste económico;
- generar una reversión monetaria;
- generar un documento correctivo;
- marcar un registro como duplicado/reemplazado;

pero no hacer desaparecer el hecho original.

## D-EXC-002 — La corrección debe preservar la naturaleza de lo ocurrido

Si el problema fue:

- dato incorrecto → corrección de dato;
- relación incorrecta → corrección de Conciliación/Asignación;
- obligación económica incorrecta → ajuste económico;
- dinero que realmente volvió → movimiento compensatorio;
- documento fiscal corregido → documento correctivo;
- duplicación de representación → consolidación/supersesión, no dinero compensatorio ficticio.

---

# 3. Taxonomía de correcciones

ControlPyme distinguirá cinco mecanismos conceptuales.

## 3.1 Corrección de metadatos

Cambio que no altera derechos, obligaciones ni caja.

Ejemplos:

- nota interna;
- descripción;
- categoría analítica;
- referencia interna;
- etiqueta.

Puede actualizarse con historial antes/después.

## 3.2 Revisión auditada de un hecho

Cambio de un dato material de un hecho confirmado cuando todavía no existen dependencias que hagan necesaria una compensación.

Ejemplos:

- corregir vencimiento antes de Cobros/Pagos relacionados;
- corregir cliente antes de Factura/Cobro;
- corregir importe de una Venta recién confirmada sin documentos ni Cobros.

La revisión conserva:

- valor previo;
- valor nuevo;
- actor;
- motivo;
- timestamp.

## 3.3 Corrección de relación

Cuando el hecho es correcto pero fue relacionado incorrectamente.

Ejemplos:

- Factura asignada a Venta equivocada;
- Cobro imputado a Venta equivocada;
- Pago aplicado a Gasto equivocado.

La solución es reemplazar/revertir la Asignación/Conciliación, no modificar dinero real.

## 3.4 Ajuste económico no monetario

Hecho correctivo que cambia un derecho u obligación sin mover caja.

Ejemplos:

- cancelación de una Venta;
- reducción comercial posterior;
- incobrable;
- condonación de deuda;
- cancelación de Gasto;
- ajuste de Comisión.

Se introduce conceptualmente **EconomicAdjustment / Ajuste económico** como mecanismo transversal.

## 3.5 Reversión o devolución monetaria

Cuando el dinero efectivamente vuelve o sale en sentido contrario.

Ejemplos:

- devolución a cliente;
- reembolso de proveedor;
- chargeback;
- transferencia rechazada;
- pago bancario revertido.

Debe existir un nuevo efecto monetario real de signo opuesto.

---

# 4. Nuevo concepto funcional: Ajuste económico

## Definición

Un **Ajuste económico** representa una modificación confirmada de una posición económica u obligación sin afirmar que hubo un movimiento de dinero.

## Puede aplicarse a

- Venta;
- Cuenta por cobrar;
- Gasto;
- Cuenta por pagar;
- Comisión;
- Obligación fiscal.

## Información mínima conceptual

- tipo de ajuste;
- importe;
- fecha efectiva;
- motivo;
- objeto afectado;
- actor que confirmó;
- evidencia;
- referencias a documentos correctivos cuando existan.

## D-EXC-003 — Los Ajustes económicos no utilizan importes negativos improvisados

El ajuste tiene:

- magnitud positiva;
- dirección/semántica explícita.

Ejemplos:

- `SALE_REDUCTION 100.000`;
- `RECEIVABLE_WRITEOFF 50.000`;
- `COMMISSION_REVERSAL 10.000`.

Esto mantiene claridad y auditabilidad.

## D-EXC-004 — Un Ajuste económico no mueve caja

Si además existe devolución o reintegro de dinero, eso requiere un hecho monetario separado.

---

# 5. Nuevo concepto funcional: Reversión monetaria

## Definición

Una **Reversión monetaria** representa que una liquidación previamente considerada efectiva dejó de serlo total o parcialmente.

Ejemplos:

- chargeback;
- transferencia entrante rechazada;
- débito revertido;
- pago bancario devuelto.

## D-EXC-005 — Reversar una liquidación conserva el Movimiento original

Debe existir:

- Movimiento original;
- Movimiento compensatorio real;
- vínculo de reversión.

La caja se modifica por el movimiento compensatorio.

## D-EXC-006 — Reversar liquidación revierte también sus asignaciones

Si un Cobro deja de ser efectivo:

- se reduce el importe efectivamente cobrado;
- se reabre CxC;
- se recalculan Comisiones.

Si un Pago deja de ser efectivo:

- se reabre la obligación correspondiente;
- se actualiza CxP.

---

# 6. Nuevo concepto funcional: Reembolso / Refund

Una devolución voluntaria de dinero no siempre significa que el pago original fuera inválido.

## Ejemplos

- empresa devuelve un anticipo al cliente;
- empresa devuelve dinero por cancelación de Venta;
- proveedor reintegra dinero por una devolución.

## D-EXC-007 — Reembolso y Reversión monetaria son distintos

**Reversión monetaria:** el movimiento original deja de considerarse liquidación efectiva.

**Reembolso:** el movimiento original fue real y válido, pero posteriormente se realiza otro movimiento económico en sentido contrario.

Ambos producen movimientos reales, pero su significado es distinto.

---

# 7. Política general de edición

## EXC-EDIT-001 — Borradores y Propuestas no confirmadas pueden descartarse

Una AIProposal pendiente puede:

- corregirse;
- rechazarse;
- sustituirse;
- descartarse según política de retención.

No forma parte de la verdad financiera.

## EXC-EDIT-002 — Metadatos no financieros pueden editarse con auditoría

Ejemplos:

- descripción;
- nota interna;
- categoría;
- etiqueta.

No requieren compensación financiera.

## EXC-EDIT-003 — Campos materiales sin dependencias pueden revisarse con historial

Una Venta/Gasto recién confirmado puede corregir:

- cliente/proveedor;
- neto;
- IVA;
- total;
- vendedor;
- fecha económica;
- vencimiento;

si no tiene todavía dependencias que hagan incompatible la revisión.

El sistema debe recalcular posiciones derivadas.

## EXC-EDIT-004 — Una dependencia material bloquea edición simple

Se consideran dependencias materiales, entre otras:

- Facturas asignadas;
- Cobros/Pagos asignados;
- Comisiones generadas;
- documentos fiscales confirmados;
- obligaciones fiscales vinculadas;
- conciliaciones confirmadas.

Cuando existen, la corrección debe pasar por flujo específico.

## EXC-EDIT-005 — Cambiar una Cuenta financiera de un movimiento real no es edición simple

Si el dinero fue registrado en la cuenta incorrecta:

- debe corregirse la realidad monetaria mediante reclasificación o ajuste auditado;
- no debe mover silenciosamente un Movimiento histórico entre cuentas si ello altera saldos históricos sin explicación.

---

# 8. Venta registrada por error sin Factura ni Cobro

## EXC-SAL-001

Si una Venta:

- no tiene Facturas asignadas;
- no tiene Cobros asignados;
- no generó Comisión;
- no tiene ajustes posteriores;

puede revertirse mediante un **Ajuste de cancelación de Venta**.

## Resultado

- deja de participar del vendido neto vigente;
- CxC pasa a 0;
- pendiente de facturar pasa a 0;
- no afecta caja;
- la Venta original queda visible como revertida/cancelada.

## Regla

No se elimina la Venta.

---

# 9. Venta facturada que debe cancelarse

## EXC-SAL-002

Una Venta con Factura emitida no debe cancelarse ignorando el documento fiscal existente.

## Flujo

1. se identifica la necesidad de cancelación/reducción;
2. la Factura original permanece registrada;
3. debe registrarse el documento correctivo externo aplicable cuando exista:
   - nota de crédito;
   - documento de anulación/reemplazo;
4. se concilia el documento correctivo con la Factura/Venta;
5. se registra Ajuste económico de Venta;
6. se recalcula:
   - facturación neta;
   - CxC;
   - estimación fiscal.

## D-EXC-008 — Nota de crédito es documento correctivo, no dinero

Registrar una Nota de crédito:

- no mueve caja;
- no constituye por sí sola un Reembolso;
- debe relacionarse con la operación económica que corrige.

---

# 10. Factura / Nota de crédito

## EXC-INV-001 — La Nota de crédito se representa con magnitud positiva y sentido correctivo

No se modela como Factura negativa improvisada.

Debe expresar:

- dirección: emitida/recibida;
- importe de corrección;
- Factura(s) afectada(s);
- evidencia documental.

## EXC-INV-002 — Una Nota de crédito no modifica una Venta/Gasto automáticamente sin conciliación

El documento puede reflejar:

- devolución;
- bonificación;
- corrección fiscal;
- anulación parcial;
- error documental.

Por tanto, el dominio debe saber qué realidad económica corrige.

## EXC-INV-003 — Factura reemplazada conserva la original

Si un documento fue emitido con datos incorrectos y luego reemplazado:

- original → Invalidada/Reemplazada;
- nueva Factura → Registrada;
- relaciones se corrigen auditadamente.

---

# 11. Venta parcialmente cobrada que se cancela o reduce

## EXC-SAL-003

Una reducción/cancelación no puede borrar el Cobro ya ocurrido.

## Flujo conceptual

1. se determina el nuevo importe económico válido;
2. se registran documentos correctivos cuando corresponda;
3. se crea Ajuste económico de Venta;
4. se revisan Allocations de Cobros;
5. cualquier importe cobrado que exceda el nuevo derecho queda como:
   - saldo a favor del cliente;
   - o importe a reembolsar;
6. se recalcula Comisión;
7. si se devuelve dinero:
   - se registra Refund saliente.

## Ejemplo

Venta total original: 121.000  
Cobrado: 121.000  
Ajuste de reducción: 24.200  
Nuevo total exigible: 96.800

Resultado:

- CxC: 0;
- saldo a favor cliente: 24.200;
- caja sigue reflejando 121.000 recibidos;
- si se devuelve 24.200, Refund reduce caja;
- Comisión debe ajustarse a la base económica final aplicable.

---

# 12. Devolución a cliente

## EXC-REF-001 — Devolver dinero siempre requiere un Movimiento saliente real

No basta con disminuir un Cobro histórico.

## EXC-REF-002 — Un Refund a cliente no es Gasto operativo

Representa devolución de fondos.

Debe mostrarse separado de:

- gastos;
- pagos a proveedores;
- retiros de socios.

## EXC-REF-003 — Devolución de anticipo

Si el cliente tenía saldo a favor no imputado:

1. se registra Refund;
2. caja disminuye;
3. saldo a favor disminuye;
4. Ventas/CxC no cambian.

## EXC-REF-004 — Devolución por cancelación/reducción de Venta

Debe existir antes o simultáneamente:

- Ajuste económico correspondiente;
- saldo a favor resultante.

El Refund cancela ese saldo a favor.

---

# 13. Chargeback / Cobro revertido

## EXC-COL-001

Cuando un banco revierte total o parcialmente un Cobro previamente confirmado:

1. se registra Reversión monetaria;
2. se crea Movimiento saliente compensatorio;
3. se revierten proporcionalmente Allocations del Cobro;
4. se reabre CxC;
5. se recalcula neto cobrado;
6. se ajusta Comisión.

## D-EXC-009 — Chargeback no cancela automáticamente la Venta

La Venta sigue existiendo salvo que también exista una devolución/cancelación económica.

El cliente vuelve a deber el importe perdido por el chargeback.

---

# 14. Comisión ante reversión de Cobro

## EXC-COM-001

Si un Cobro que generó Comisión deja de ser efectivo, la Comisión ganada debe recalcularse según el Cobro neto efectivo restante.

## EXC-COM-002 — Comisión pendiente todavía no pagada

Se registra Ajuste de Comisión que reduce la obligación pendiente.

## EXC-COM-003 — Comisión ya pagada

Si la Comisión correspondiente ya fue pagada al Vendedor, la corrección no puede eliminar el Pago.

Debe surgir una posición explícita a recuperar/compensar frente al Vendedor.

Para el MVP:

- se registra **CommissionAdjustment**;
- el importe puede compensarse contra futuras Comisiones del mismo Vendedor;
- debe mostrarse separadamente como saldo de ajuste.

## D-EXC-010 — No usar Comisiones negativas ordinarias

Las correcciones se representan mediante Ajustes de Comisión, conservando origen y razón.

---

# 15. Cobro duplicado

Hay dos casos distintos.

## EXC-DUP-001 — Duplicación de registro de una única realidad monetaria

Ejemplo:

- usuario registra Cobro manual;
- luego importación crea accidentalmente otro registro para la misma transferencia.

Esto es duplicación de representación, no dos Cobros reales.

### Resolución

1. identificar un registro canónico;
2. marcar el duplicado como Duplicate/Superseded;
3. mover/reconstruir sus relaciones hacia el canónico;
4. eliminar de los cálculos cualquier efecto duplicado;
5. no crear Movimiento compensatorio ficticio.

## EXC-DUP-002 — Dos movimientos reales iguales no son duplicados

Si el banco confirma dos transferencias distintas por el mismo importe:

- ambas afectan caja;
- aunque parezcan idénticas.

La resolución depende de si una de ellas fue un pago/cobro accidental real y posteriormente se devuelve.

## D-EXC-011 — “Mismo importe” nunca es suficiente para deduplicar automáticamente dinero

---

# 16. Pago duplicado

Aplican las mismas reglas que Cobro duplicado.

## EXC-DUP-003

Si existe una única salida real representada dos veces:

- consolidar representación;
- no crear ingreso compensatorio.

## EXC-DUP-004

Si salieron dos transferencias reales por error:

- existen dos Pagos/Movimientos reales;
- el exceso queda como anticipo/saldo a favor frente al proveedor;
- si el proveedor lo devuelve, registrar SupplierRefund entrante.

---

# 17. Pago superior a la deuda

## EXC-PAY-001

Si un Pago real supera la obligación:

- solo se asigna hasta el saldo pendiente;
- el excedente queda no imputado/anticipo.

## EXC-PAY-002 — No se produce CxP negativa

Ejemplo:

Gasto pendiente: 100.000  
Pago: 120.000

Resultado:

- CxP Gasto: 0;
- anticipo/saldo proveedor: 20.000;
- caja: -120.000.

---

# 18. Reembolso de proveedor

## EXC-REF-005

Cuando un proveedor devuelve dinero:

- se registra **SupplierRefund** como entrada monetaria;
- caja aumenta;
- no se registra como Venta;
- no se registra como Cobro comercial.

Puede cancelar:

- anticipo a proveedor;
- saldo a favor;
- ajuste de Gasto previamente reconocido.

## EXC-REF-006

Si el reembolso corresponde a una reducción económica de un Gasto ya reconocido:

- debe existir Ajuste económico del Gasto;
- el Refund explica el dinero que volvió.

---

# 19. Pago rechazado o revertido

## EXC-PAY-003

Si un Payment saliente fue considerado efectivo pero el banco lo devuelve/rechaza:

1. se registra Reversión monetaria entrante;
2. caja aumenta;
3. se revierten Allocations;
4. la obligación vuelve a quedar pendiente.

## Regla

No se registra SupplierRefund, porque el pago original nunca terminó siendo una liquidación efectiva frente al proveedor.

---

# 20. Gasto registrado por error sin Pago ni Factura

## EXC-EXP-001

Puede revertirse mediante Ajuste económico de cancelación si no existen dependencias.

Resultado:

- Gasto vigente disminuye;
- CxP pasa a 0;
- caja no cambia;
- historial conserva el Gasto original.

---

# 21. Gasto incorrecto con Factura o Pago relacionado

## EXC-EXP-002

Si existen dependencias, la corrección debe tratar cada dimensión:

- documento fiscal;
- obligación económica;
- dinero pagado.

## Ejemplo

Gasto: 500.000  
Pago realizado: 500.000  
Luego se determina que el Gasto válido era 400.000.

Resultado conceptual:

1. Ajuste económico reduce Gasto en 100.000;
2. el Pago original permanece 500.000;
3. quedan 100.000 de saldo a favor frente al proveedor;
4. si proveedor devuelve:
   - SupplierRefund +100.000;
5. si queda como crédito futuro:
   - puede imputarse a otro Gasto posteriormente.

---

# 22. Venta incobrable

## EXC-REC-001 — Incobrable no equivale a Cobro

Cuando se decide dejar de exigir total o parcialmente un saldo:

- no existe entrada de caja;
- no debe marcarse la Venta como “Cobrada”.

## Mecanismo

Registrar:

`RECEIVABLE_WRITEOFF`

por el importe que deja de considerarse cobrable.

## Resultado

- CxC disminuye;
- caja no cambia;
- Cobrado no aumenta;
- Comisión no se genera;
- la Venta original permanece histórica.

## D-EXC-012 — Incobrables se reportan separadamente

El KPI “vendido” histórico no se reescribe como si la Venta nunca hubiera existido.

El producto debe poder distinguir:

- vendido;
- cobrado;
- incobrable.

La interpretación contable formal queda fuera del MVP.

---

# 23. Quita, bonificación o descuento posterior

## EXC-SAL-004

Si la empresa acuerda reducir el importe que el cliente debe:

- se registra Ajuste económico comercial;
- CxC disminuye;
- si estaba facturado, debe vincularse documento correctivo cuando corresponda;
- caja no cambia;
- Comisión potencial/final se recalcula sobre la base económica ajustada aplicable.

## Diferencia con incobrable

**Quita/descuento:** cambia el importe económico acordado.

**Incobrable:** el importe original sigue representando la Venta histórica, pero se decide no cobrarlo.

---

# 24. Condonación o reducción de deuda con proveedor

## EXC-PAYABLE-001

Si un proveedor reduce o perdona una obligación:

- no se registra Pago ficticio;
- se registra Ajuste económico de CxP/Gasto según el significado;
- caja no cambia.

Si el Gasto económico también se reduce, el Ajuste debe reflejarlo.

Si solo se extingue una obligación por acuerdo posterior, debe distinguirse del Gasto original.

---

# 25. Factura con importe diferente a Venta/Gasto

## EXC-DIFF-001

Una diferencia material no se resuelve automáticamente.

El sistema debe permitir:

- asignar solo la porción compatible;
- dejar remanente sin asignar;
- marcar diferencia;
- proponer revisión.

## Posibles resoluciones

- Venta/Gasto estaba mal y debe corregirse;
- Factura estaba mal y será reemplazada;
- existe una Nota de crédito/débito;
- la Factura cubre varias operaciones;
- existe diferencia legítima.

## D-EXC-013 — No “ajustar” Ventas/Gastos a la Factura por conveniencia

Documento y hecho económico siguen siendo conceptos diferentes.

---

# 26. Factura duplicada

## EXC-DUP-005 — Mismo Documento subido varias veces

Debe detectarse cuando sea posible mediante:

- hash de archivo;
- identidad fiscal;
- número de Factura;
- emisor;
- fecha;
- importe.

Si es la misma evidencia:

- puede conservarse la carga como evidencia duplicada;
- no debe crear otra Invoice oficial.

## EXC-DUP-006 — Misma numeración con datos distintos

No deduplicar silenciosamente.

Debe marcarse conflicto porque podría tratarse de:

- documento corregido;
- OCR incorrecto;
- fraude/error externo;
- numeración duplicada real.

---

# 27. Corrección de Asignación

## EXC-ALLOC-001

Si una Factura/Cobro/Pago fue asignada al objeto equivocado:

1. se registra reversión/reemplazo de Allocation;
2. la asignación histórica deja de participar en cálculos;
3. se crea nueva Allocation;
4. se recalculan posiciones;
5. se registran efectos derivados.

## EXC-ALLOC-002 — Reasignar Cobro puede modificar Comisión

Si un Cobro pasa de Venta A a Venta B:

- se recalcula Comisión de A;
- se recalcula Comisión de B;
- cualquier Comisión ya pagada requiere Ajuste correspondiente.

## EXC-ALLOC-003 — Reasignar no mueve caja

El dinero real no cambió.

---

# 28. Corrección de Conciliación

## EXC-RECNC-001

Una Conciliación confirmada incorrecta pasa a **Reemplazada**, no vuelve a Propuesta.

Se crea:

- registro de corrección;
- nueva Conciliación cuando corresponda;
- nuevas/revertidas Allocations asociadas.

## EXC-RECNC-002

El sistema debe conservar:

- propuesta original;
- decisión original;
- motivo de corrección;
- nueva decisión.

---

# 29. Obligación fiscal rectificada

## EXC-TAX-001

Una Obligación fiscal confirmada no se edita silenciosamente si ya:

- tiene Pagos;
- fue utilizada en reportes cerrados operativamente;
- tiene evidencia externa.

## Mecanismo

Registrar ajuste/rectificación que:

- aumenta o disminuye la obligación vigente;
- conserva importe original;
- conserva evidencia de rectificación.

## EXC-TAX-002 — Pago superior tras rectificación

Si una obligación queda reducida por debajo de lo ya pagado:

- no se produce saldo negativo;
- surge **saldo fiscal a favor** derivado;
- no aumenta caja;
- puede quedar pendiente de compensación/reintegro futuro.

## EXC-TAX-003 — Reintegro fiscal real

Si la autoridad devuelve dinero:

- se registra entrada monetaria real;
- se aplica contra el saldo fiscal a favor;
- no se clasifica como Venta.

---

# 30. Transferencia entre cuentas con diferencia

## EXC-TRF-001 — Diferencia explicada por comisión bancaria

Ejemplo:

Sale 1.000.000 de A.  
Entra 997.500 en B.  
Comisión: 2.500.

Resolución:

- Transferencia interna: 997.500 o importe económico transferido según evidencia;
- comisión bancaria: 2.500 como operación separada;
- suma de salidas explica el débito original.

No ocultar el cargo en la Transferencia.

## EXC-TRF-002 — Diferencia no explicada

La Transferencia permanece:

- Parcial/Con diferencia;
- requiere revisión.

No se crea Ajuste de caja automático para “hacer cuadrar”.

---

# 31. Movimiento bancario revertido por el banco

## EXC-CASH-001

Si la fuente bancaria informa reversión real:

- conservar movimiento original;
- registrar movimiento compensatorio;
- vincular ambos;
- recalcular clasificación y obligaciones relacionadas.

## EXC-CASH-002 — Corrección de metadatos del banco sin cambio monetario

Si el banco corrige:

- descripción;
- referencia;
- contraparte;

pero no saldo/importe/fecha monetaria material, puede actualizarse evidencia externa con historial sin crear movimiento compensatorio.

## EXC-CASH-003 — Cambio real de importe

Si la fuente corrige importe y el saldo efectivo cambia:

- no sobrescribir el importe histórico sin explicación;
- representar diferencia mediante corrección monetaria explícita.

---

# 32. Ajuste manual de caja

## EXC-CASH-004 — El saldo de una Cuenta nunca se “edita”

Si existe diferencia entre saldo físico/bancario y saldo derivado, el usuario puede registrar **CashAdjustment**.

## Requisitos

- Cuenta financiera;
- importe;
- dirección;
- fecha;
- motivo;
- evidencia o explicación;
- usuario autorizado.

## EXC-CASH-005 — Ajuste de caja no es ingreso/gasto por defecto

Debe aparecer como categoría financiera separada hasta que se explique su naturaleza.

## EXC-CASH-006 — Ajuste de caja no puede utilizarse para ocultar conciliaciones pendientes

La UX debe advertir cuando el usuario intenta ajustar un saldo mientras existen movimientos sin clasificar que podrían explicar la diferencia.

---

# 33. Diferencias de redondeo

## D-EXC-014 — Saldos oficiales son exactos a la unidad mínima de la moneda

No existe una tolerancia oculta de pesos/euros/dólares completos.

## EXC-RND-001

Después de aplicar las reglas de redondeo acumulativo de CPY-BASE-03, una operación debe cerrar exactamente a la unidad monetaria mínima.

## EXC-RND-002 — Ajuste explícito de redondeo

Si evidencia externa produce una diferencia inevitable de hasta **una unidad mínima de la moneda por operación**:

- puede registrarse Ajuste de redondeo explícito;
- requiere motivo;
- se audita;
- no se aplica automáticamente fuera de reglas deterministas.

Ejemplo para moneda con centavos:

máximo ajuste ordinario de redondeo: 0,01.

## EXC-RND-003

Diferencias mayores se consideran diferencias reales y requieren resolución, no tolerancia.

---

# 34. Movimiento/Cobro/Pago con fecha incorrecta

## EXC-DATE-001

Si el dato fue ingresado manualmente y no hay dependencias externas, puede realizarse revisión auditada.

## EXC-DATE-002

Si la fecha proviene de evidencia bancaria confirmada:

- la evidencia monetaria prevalece;
- una discrepancia con la fecha informada manualmente se resuelve conciliando las dos referencias.

## EXC-DATE-003

Cambiar fecha efectiva puede afectar:

- KPI por período;
- vencimiento;
- comisión generada;
- forecast histórico.

Por eso toda corrección de fecha monetaria debe quedar auditada.

---

# 35. Cambio de cliente/proveedor después de confirmar

## EXC-PARTY-001

Sin dependencias:

- revisión auditada permitida.

## EXC-PARTY-002

Con Factura, Cobro/Pago o documentos relacionados:

- no cambiar silenciosamente;
- corregir Conciliaciones/Asignaciones;
- revisar documentación;
- recalcular saldos a favor y obligaciones.

---

# 36. Cambio de vendedor después de confirmar Venta

## EXC-SELLER-001

Sin Cobros/comisiones:

- puede corregirse mediante revisión auditada;
- debe definirse explícitamente qué porcentaje queda congelado con el nuevo Vendedor.

## EXC-SELLER-002

Con Comisión ya generada:

- requiere corrección material;
- se revierte/ajusta Comisión anterior;
- se genera obligación correspondiente al Vendedor correcto según la política comercial aprobada;
- Pagos ya realizados no desaparecen.

---

# 37. Cambio de porcentaje de Comisión

## EXC-COM-004

Cambiar configuración del Vendedor no altera Ventas históricas.

## EXC-COM-005

Si una Venta concreta tenía porcentaje incorrecto:

- sin Cobros: revisión auditada del snapshot de Comisión;
- con Cobros: Adjustment de Comisión que explique diferencia;
- con Comisión pagada: saldo de ajuste frente al Vendedor.

---

# 38. Error de IVA o impuestos en una Factura

## EXC-TAX-004

ControlPyme no corrige una Factura fiscal externa simplemente editando sus importes si el documento real fue emitido con otros valores.

Debe distinguirse:

- error de extracción OCR → corregir interpretación;
- error del documento externo → registrar documento correctivo externo;
- error de Venta/Gasto → ajuste económico separado.

---

# 39. Idempotencia y repetición de entradas

## EXC-IDEM-001

Reprocesar el mismo mensaje, webhook, archivo o línea de importación no debe crear hechos duplicados.

## EXC-IDEM-002

Cada fuente externa debe conservar, cuando exista:

- identificador externo;
- hash;
- cuenta/origen;
- timestamp;
- referencia.

## EXC-IDEM-003

Si no existe identificador externo suficiente, el sistema puede detectar potencial duplicado, pero debe evitar autoeliminar hechos solo por similitud.

---

# 40. Eliminación de documentos/evidencias

## EXC-DOC-001

Un Documento no vinculado y cargado por error puede eliminarse físicamente solo según la futura política de retención/seguridad.

## EXC-DOC-002

Un Documento/Evidence que respalda un hecho financiero confirmado no debe desaparecer sin dejar rastro.

Como mínimo debe conservarse:

- metadata;
- vínculo histórico;
- motivo de eliminación/restricción;
- actor.

La política definitiva se cierra en CPY-BASE-12.

---

# 41. Correcciones retroactivas

## D-EXC-015 — El MVP no tendrá cierre contable rígido de períodos

ControlPyme no es un libro contable formal.

Por tanto, una corrección puede afectar períodos anteriores.

## Reglas

- debe conservar fecha efectiva;
- debe conservar fecha de registro/corrección;
- reportes históricos deben poder explicar que una cifra cambió;
- la UX debe advertir si se modifica información de un período pasado.

Un mecanismo formal de “período cerrado” queda fuera del MVP inicial.

---

# 42. Permisos para correcciones materiales

## D-EXC-016

Las correcciones que puedan modificar:

- caja;
- CxC;
- CxP;
- Comisiones;
- Obligaciones fiscales;
- importes históricos;

requieren un actor con privilegio financiero elevado.

En el MVP, el **Administrador** siempre puede realizarlas.

El Operador podrá hacerlo únicamente si la matriz final de permisos lo autoriza.

El Vendedor no puede ejecutar reversos financieros generales.

---

# 43. Matriz de casos y mecanismo correcto

| Caso | Editar | Ajuste económico | Movimiento compensatorio | Reasignar | Documento correctivo |
|---|---:|---:|---:|---:|---:|
| Nota interna incorrecta | Sí | No | No | No | No |
| Venta recién creada, importe incorrecto, sin dependencias | Revisión auditada | No | No | No | No |
| Venta facturada a cancelar | No simple | Sí | Solo si devuelve dinero | Sí posible | Sí |
| Cobro asignado a Venta equivocada | No | No | No | Sí | No |
| Chargeback | No | Comisión/CxC derivados | Sí | Reversa asignación | No necesariamente |
| Anticipo devuelto a cliente | No | No | Sí (Refund) | Reduce saldo a favor | No |
| Gasto pagado por importe superior al válido | No simple | Sí | Solo si proveedor reintegra | Sí | Puede |
| Pago bancario rechazado | No | Reabre obligación | Sí | Revierte asignación | No |
| Incobrable | No | Sí | No | No | No |
| Quita comercial | No simple | Sí | Solo si hay devolución | Puede | Si estaba facturado |
| Factura duplicada por subida repetida | No | No | No | Consolidar | No |
| Dos pagos bancarios reales iguales | No | No | Ambos existen | Según destino | No |
| Obligación fiscal rectificada | No simple | Sí | Solo si hay reintegro/pago extra | Sí | Evidencia externa |
| Transferencia con comisión | No | Gasto comisión | Sí ya existente | Conciliar | Evidencia bancaria |
| Diferencia de caja real | No | No por defecto | CashAdjustment | No | Evidencia |
| Diferencia de 0,01 por redondeo | No | Ajuste de redondeo | No | No | No |

---

# 44. Estados de vida refinados

CPY-BASE-04 reservó estados de corrección. Esta etapa los concreta conceptualmente.

## Venta/Gasto

- Confirmado
- Revertido/Cancelado mediante Ajuste

## Factura

- Registrada
- Reemplazada/Invalidada
- Corregida mediante documento correctivo asociado

## Cobro/Pago

- Confirmado
- Revertido total/parcialmente mediante Reversión monetaria

## Comisión

- Vigente
- Ajustada/Revertida mediante CommissionAdjustment

## Obligación fiscal

- Vigente
- Rectificada mediante Adjustment

## Conciliación

- Propuesta
- Confirmada
- Rechazada
- Reemplazada

## Asignación

- Activa
- Revertida/Reemplazada

---

# 45. Invariantes de excepciones

## INV-EXC-001

Corregir una operación no puede hacer desaparecer un Movimiento monetario que realmente ocurrió.

## INV-EXC-002

Devolver dinero requiere un movimiento real contrario.

## INV-EXC-003

Una reversión bancaria real debe modificar caja.

## INV-EXC-004

Una corrección de asignación nunca modifica caja por sí sola.

## INV-EXC-005

Una Nota de crédito no equivale automáticamente a Reembolso.

## INV-EXC-006

Un Incobrable no equivale a Cobro.

## INV-EXC-007

Un Pago rechazado no equivale a Reembolso de proveedor.

## INV-EXC-008

Un duplicado de representación no se corrige creando dinero compensatorio ficticio.

## INV-EXC-009

Dos movimientos reales no se fusionan únicamente porque tengan mismo importe y fecha próxima.

## INV-EXC-010

Toda corrección material debe conservar motivo y actor.

## INV-EXC-011

Un ajuste económico no modifica caja.

## INV-EXC-012

Un ajuste de caja no debe alterar Ventas/Gastos por defecto.

## INV-EXC-013

Comisiones pagadas nunca se borran; las correcciones posteriores generan posiciones de ajuste.

## INV-EXC-014

Los saldos nunca se vuelven negativos por una asignación ordinaria.

## INV-EXC-015

Una diferencia mayor a la unidad mínima de moneda no puede cerrarse como simple redondeo.

---

# 46. Ejemplos verificables

## EJ-EXC-001 — Venta errónea sin dependencias

Venta confirmada:

- Neto 100.000
- IVA 21.000
- Total 121.000
- Sin Factura
- Sin Cobro

Se determina que nunca existió.

Acción:

- Ajuste `SALE_CANCELLATION` 121.000.

Resultado:

- CxC: 0;
- vendido vigente neto: 0 para esa Venta ajustada;
- caja: 0;
- original sigue visible.

---

## EJ-EXC-002 — Chargeback parcial

Venta:

- Total 121.000
- Cobrado 121.000
- Comisión 10% sobre neto 100.000 = 10.000

Banco revierte 60.500.

Resultado:

- Movimiento saliente: 60.500;
- caja neta recibida por esa Venta: 60.500;
- CxC reabierta: 60.500;
- neto cobrado efectivo: 50.000;
- Comisión objetivo: 5.000;
- Adjustment comisión: -5.000 semántico, representado como ajuste explícito.

Si ya se pagaron 10.000 de Comisión:

- aparece saldo de ajuste de 5.000 a compensar con el Vendedor.

---

## EJ-EXC-003 — Anticipo devuelto

Cliente transfirió 200.000 sin Venta.

Antes:

- caja +200.000;
- saldo a favor cliente 200.000.

Empresa devuelve 200.000.

Después:

- Refund saliente 200.000;
- caja neta 0;
- saldo a favor 0;
- Ventas 0;
- Gastos 0.

---

## EJ-EXC-004 — Pago real duplicado

Proveedor debía 100.000.

Por error se transfieren dos veces 100.000.

Resultado:

- caja -200.000;
- Gasto pagado: 100.000;
- anticipo/saldo proveedor: 100.000.

Proveedor reintegra 100.000:

- SupplierRefund +100.000;
- saldo proveedor 0;
- caja neta -100.000.

No se elimina ninguno de los movimientos reales.

---

## EJ-EXC-005 — Venta incobrable parcial

Venta total: 121.000  
Cobrado: 60.500  
Saldo: 60.500

Se decide dar por incobrables 20.000.

Resultado:

- CxC pendiente: 40.500;
- caja: sin cambio;
- Cobrado: sigue 60.500;
- Incobrable acumulado: 20.000;
- Comisión: solo sobre dinero efectivamente cobrado.

---

## EJ-EXC-006 — Nota de crédito sin devolución inmediata

Venta facturada: 121.000  
Cobrado: 0

Se emite Nota de crédito por 24.200 y se acuerda nuevo total 96.800.

Resultado:

- Ajuste comercial: -24.200 semántico;
- CxC: 96.800;
- Facturación neta/documentada se ajusta mediante Nota de crédito;
- caja: 0.

---

## EJ-EXC-007 — Cobro imputado a Venta equivocada

Cobro: 121.000  
Asignado por error a Venta A.

Corrección:

1. Allocation A → Revertida.
2. Comisión de A se ajusta a 0.
3. Nueva Allocation → Venta B.
4. Comisión de B se genera según su vendedor/regla.
5. Caja no cambia.

---

# 47. Decisiones nuevas de esta etapa

## D-EXC-017 — Introducir Ajuste económico como concepto transversal

**Problema:** algunas posiciones cambian sin dinero, y modelarlas como pagos/cobros falsos rompería la separación fundamental.

**Decisión:** incorporar EconomicAdjustment.

**Consecuencia:** el modelo conceptual consolidado deberá añadir este concepto.

---

## D-EXC-018 — Introducir Refund y MonetaryReversal como semánticas explícitas

**Problema:** una devolución voluntaria y un pago rechazado producen movimientos opuestos, pero significan cosas distintas.

**Decisión:** distinguir:

- Refund;
- MonetaryReversal.

**Consecuencia:** la implementación podrá compartir infraestructura monetaria, pero no semántica de dominio.

---

## D-EXC-019 — Incobrable no reduce Cobrado ni inventa dinero

**Decisión:** reduce la posición por cobrar mediante Ajuste no monetario y se reporta separado.

---

## D-EXC-020 — Duplicado lógico y duplicado real son casos distintos

**Decisión:** una representación duplicada se consolida; dos movimientos bancarios reales se conservan.

---

## D-EXC-021 — Diferencia de redondeo ordinaria máxima: una unidad mínima

**Decisión:** solo puede usarse Ajuste de redondeo explícito hasta la unidad mínima de la moneda por operación.

---

## D-EXC-022 — Sin cierre contable rígido en MVP

**Decisión:** permitir correcciones retroactivas auditadas.

**Razón:** ControlPyme es control financiero operativo, no libro contable.

---

# 48. Refinamientos al modelo de dominio

Esta etapa agrega conceptualmente:

- **EconomicAdjustment / Ajuste económico**
- **Refund / Reembolso**
- **MonetaryReversal / Reversión monetaria**
- **CashAdjustment / Ajuste de caja** como tipo monetario explícito
- posiciones derivadas de:
  - saldo a recuperar/compensar de Vendedor;
  - saldo fiscal a favor;
  - incobrables;
  - ajustes comerciales.

Estos conceptos deberán incorporarse al documento consolidado de dominio cuando preparemos la baseline v1.0.

---

# 49. Temas deliberadamente fuera del MVP o pospuestos

No se define todavía:

- contabilidad formal de pérdidas por incobrables;
- asientos contables;
- tratamiento legal/fiscal detallado de cada tipo de Nota de crédito;
- retenciones y percepciones complejas;
- intereses de mora;
- cobranza judicial;
- gestión de litigios;
- cierres contables por período;
- aprobación multinivel avanzada;
- multimoneda en reembolsos;
- reglas locales específicas de organismos fiscales.

ControlPyme conservará evidencia y trazabilidad suficientes para integrarse con procesos contables/fiscales externos.

---

# 50. Criterio de cierre

CPY-BASE-06 se considera cerrado para baseline inicial cuando queda definido:

1. qué se puede editar;
2. qué requiere revisión auditada;
3. qué requiere Ajuste económico;
4. qué requiere Movimiento compensatorio;
5. cómo se corrigen Allocations y Conciliaciones;
6. cómo se tratan duplicados;
7. qué ocurre con Cobros/Pagos revertidos;
8. cómo se tratan devoluciones;
9. cómo se tratan incobrables y quitas;
10. cómo se corrigen Comisiones;
11. cómo se rectifican obligaciones fiscales;
12. cómo se corrige caja sin sobrescribir saldo;
13. qué tolerancia de redondeo existe;
14. qué hechos nuevos deben incorporarse al modelo conceptual.

La siguiente etapa es **CPY-BASE-07 — Caja, conciliación y forecast**.

<!-- END CPY-BASE-06 v0.1 -->


---

## FUENTE CPY-BASE-07 v0.1

**Archivo original:** `07_caja_conciliacion_forecast_v0.1.md`

<!-- BEGIN CPY-BASE-07 v0.1 -->

# ControlPyme AI — Caja, conciliación y forecast

**Documento:** CPY-BASE-07  
**Versión:** 0.1  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-08-31  
**Dependencias:** CPY-BASE-01 a CPY-BASE-06

---

# 1. Objetivo

Definir de forma determinista cómo ControlPyme AI calcula y explica:

- caja actual;
- saldo por cuenta;
- caja comprometida;
- caja libre confirmada;
- reservas estimadas;
- caja libre estimada;
- forecast;
- movimientos pendientes de clasificación;
- conciliación documental y monetaria;
- diferencias entre saldo calculado y saldo observado.

Esta etapa cierra el núcleo financiero previo a diseñar navegación, pantallas y UX.

---

# 2. Principios rectores

## D-CASH-001 — Caja es dinero real, no derechos ni obligaciones

Caja se construye exclusivamente con:

- saldo inicial confirmado;
- Movimientos de caja confirmados;
- Ajustes de caja confirmados.

No se construye sumando:

- Ventas;
- Facturas;
- CxC;
- Gastos;
- CxP;
- estimaciones.

## D-CASH-002 — Caja calculada y saldo observado son conceptos distintos

ControlPyme debe poder distinguir:

### Caja / saldo calculado

Saldo explicable mediante Movimientos de caja registrados.

### Saldo observado

Saldo informado por una fuente externa confiable o por un conteo físico.

Ejemplos:

- saldo de cuenta bancaria;
- saldo de billetera;
- arqueo de efectivo.

Una diferencia entre ambos no autoriza a sobrescribir el saldo calculado.

## D-CASH-003 — La diferencia debe quedar visible hasta resolverse

Si:

`Saldo observado ≠ Saldo calculado`

ControlPyme debe mostrar una diferencia de conciliación y permitir resolverla mediante:

- importación de movimientos faltantes;
- identificación de duplicados;
- reversión/corrección;
- CashAdjustment explícito cuando corresponda.

---

# 3. Cuentas incluidas en caja

## R-CASH07-001 — Una Cuenta financiera define si participa de la caja consolidada

Cada Cuenta financiera tendrá conceptualmente una propiedad:

`incluida_en_caja`

Por defecto, las cuentas monetarias propias de la empresa se incluyen.

Ejemplos:

- banco;
- billetera;
- efectivo.

## R-CASH07-002 — Activa/Inactiva e incluida/excluida son dimensiones distintas

Una cuenta Inactiva puede conservar saldo.

Inactivarla:

- impide nuevas operaciones ordinarias;
- no elimina el saldo;
- no la excluye automáticamente de caja.

## R-CASH07-003 — Excluir una cuenta con saldo requiere acción explícita y explicación

La UX debe advertir que excluir una cuenta con saldo altera la lectura consolidada.

No se utilizará como mecanismo para ocultar diferencias.

---

# 4. Saldo calculado por Cuenta

## R-CASH07-004

A una fecha de corte `T`:

`Saldo calculado cuenta(T) = Saldo inicial + Entradas confirmadas hasta T - Salidas confirmadas hasta T`

## R-CASH07-005

Transferencias propias:

- reducen saldo de origen;
- aumentan saldo de destino;
- no alteran caja consolidada.

## R-CASH07-006

Un Movimiento sin clasificar participa del saldo.

Su falta de explicación no elimina la realidad monetaria.

---

# 5. Caja actual

## Definición

La **Caja actual** es el total monetario registrado y explicable en las Cuentas financieras incluidas.

## R-CASH07-007

`Caja actual = Σ Saldo calculado de cuentas incluidas en caja`

## R-CASH07-008 — Caja actual puede ser negativa

Si una Cuenta admite descubierto o una corrección produce saldo negativo, el sistema no debe forzar cero.

## R-CASH07-009 — La Caja actual no depende de que todos los movimientos estén clasificados

Un Movimiento bancario real sin clasificar ya afecta Caja actual.

## R-CASH07-010 — Caja actual siempre tiene fecha de corte

En operación diaria, la fecha de corte por defecto es “ahora/hoy”.

En reportes históricos puede calcularse a una fecha anterior.

---

# 6. Saldo observado y diferencia de conciliación

## Definición

Cuando existe una observación externa confiable:

`Diferencia de conciliación = Saldo observado - Saldo calculado`

## R-CASH07-011 — Diferencia cero

Si la diferencia es exactamente cero a la precisión de la moneda, el saldo está conciliado cuantitativamente para esa observación.

## R-CASH07-012 — Diferencia no cero

Debe mostrarse:

- importe;
- cuenta;
- fecha/hora de observación;
- fuente;
- antigüedad;
- movimientos pendientes potencialmente relacionados.

## R-CASH07-013 — Saldo observado no reemplaza Caja actual oficial

Hasta resolver la diferencia, ControlPyme conserva como saldo oficial el saldo calculado.

Debe mostrar claramente:

- saldo calculado;
- saldo observado;
- diferencia.

## R-CASH07-014 — Un saldo observado tiene fecha

Nunca debe mostrarse como equivalente a “saldo actual” sin indicar cuándo fue observado.

---

# 7. Caja comprometida confirmada

## Definición

La **Caja comprometida confirmada** representa dinero actual que ya está respaldado por obligaciones monetarias confirmadas y todavía pendientes de liquidación.

## R-COMMIT-001 — Componentes incluidos

Incluye, sin doble contabilización:

1. saldo pendiente de Gastos confirmados;
2. Comisiones generadas pendientes de pago;
3. Obligaciones fiscales confirmadas pendientes;
4. saldos a favor de clientes todavía no consumidos o devueltos;
5. otras obligaciones monetarias confirmadas incorporadas explícitamente al dominio.

## R-COMMIT-002 — No incluye estimaciones

No incluye:

- ocurrencias recurrentes Previstas;
- IVA estimado no confirmado;
- Comisiones potenciales de Ventas no cobradas;
- pagos/egresos hipotéticos.

## R-COMMIT-003 — No incluye importes ya pagados

Toda obligación se incluye únicamente por su saldo pendiente.

## R-COMMIT-004 — No incluye anticipos a proveedores como nueva obligación

El anticipo ya salió de Caja.

Puede representar un activo/saldo a favor frente al proveedor, pero no vuelve a restarse como compromiso.

## R-COMMIT-005 — Las obligaciones se incluyen aunque estén vencidas o tengan fecha futura

Caja comprometida responde:

> ¿Qué parte del dinero ya tiene un destino económico confirmado?

Por eso utiliza el saldo confirmado completo, independientemente del vencimiento.

La dimensión temporal se analiza separadamente en forecast.

## R-COMMIT-006 — Caja comprometida puede superar Caja actual

Esto representa un déficit de cobertura y debe mostrarse, no truncarse.

---

# 8. Caja libre confirmada

## Definición

La **Caja libre confirmada** es la parte de la Caja actual que no está respaldada por obligaciones monetarias ya confirmadas.

## Fórmula

`Caja libre confirmada = Caja actual - Caja comprometida confirmada`

## R-FREE-001

Puede ser negativa.

Un valor negativo significa que la empresa no dispone hoy de caja suficiente para cubrir todos sus compromisos confirmados.

## R-FREE-002

No debe llamarse simplemente “saldo disponible bancario”.

Es una métrica de ControlPyme, no un saldo ofrecido por el banco.

---

# 9. Reservas estimadas

Las estimaciones deben mantenerse separadas de compromisos confirmados.

## Definición

**Reservas estimadas** son importes previsibles que razonablemente deberían considerarse al evaluar disponibilidad futura, pero que todavía no son obligaciones confirmadas.

## Componentes del MVP

### R-RES-001 — IVA / impuestos estimados

Se incluye el importe fiscal estimado positivo que todavía no haya sido sustituido por una Obligación fiscal confirmada equivalente.

### R-RES-002 — Ocurrencias de gastos recurrentes previstas

Se incluyen ocurrencias Previstas dentro del horizonte de reserva que:

- todavía no se materializaron;
- no fueron omitidas;
- no fueron reemplazadas por un Gasto confirmado.

### R-RES-003 — No duplicar estimación y obligación

Cuando una estimación se materializa:

- sale de Reservas estimadas;
- entra, cuando corresponda, en Caja comprometida confirmada.

### R-RES-004 — Comisión potencial se trata como reserva condicional

La Comisión de una Venta todavía no cobrada no se resta de la Caja actual.

Se incorpora al forecast únicamente cuando está asociada a un Cobro esperado.

Razón: solo nacerá si primero ocurre el ingreso que la origina.

---

# 10. Horizonte operativo de reserva

## D-CASH-004 — Horizonte de reserva inicial: 30 días

Para la métrica de **Caja libre estimada**, el MVP utiliza por defecto un horizonte operativo de 30 días calendario.

La UI futura podrá permitir visualizar otros horizontes sin cambiar la regla de dominio.

## R-RES-005

Las ocurrencias recurrentes previstas se reservan en Caja libre estimada solo si su fecha esperada cae dentro de los próximos 30 días.

## R-RES-006

Las estimaciones fiscales se incluyen si:

- tienen vencimiento esperado dentro del horizonte;
- o no tienen fecha pero corresponden al período fiscal operativo que se está reservando.

Las estimaciones sin fecha deben mostrarse explícitamente como “sin fecha programada”.

---

# 11. Caja libre estimada

## Definición

La **Caja libre estimada** busca responder:

> Si respetamos los compromisos ya confirmados y reservamos los egresos previsibles próximos, ¿cuánto de la caja actual parece realmente libre?

## Fórmula

`Caja libre estimada 30d = Caja actual - Caja comprometida confirmada - Reservas estimadas 30d`

## R-FREE-003

La métrica debe mostrar siempre el horizonte:

- `Caja libre estimada · 30 días`

No debe presentarse como una verdad atemporal.

## R-FREE-004

Puede ser negativa.

## R-FREE-005

No incorpora CxC futuras como si ya fueran caja.

Los cobros esperados pertenecen al forecast.

Esto evita llamar “libre hoy” a dinero que todavía no existe.

---

# 12. Resumen de las cuatro cifras principales

| Métrica | Qué contiene | Qué no contiene |
|---|---|---|
| Caja actual | dinero real registrado | obligaciones futuras |
| Caja comprometida confirmada | obligaciones confirmadas pendientes | estimaciones |
| Caja libre confirmada | caja - compromisos confirmados | cobros futuros |
| Caja libre estimada 30d | caja - compromisos - reservas próximas | cobros futuros |

El forecast responde una pregunta distinta: cómo evolucionará la caja si ocurren entradas y salidas futuras.

---

# 13. Forecast

## Objetivo

Proyectar la evolución temporal de la Caja actual utilizando derechos, obligaciones y estimaciones todavía no realizadas monetariamente.

## D-FORECAST-001 — Horizonte base: 90 días

El forecast operativo del MVP se calcula por defecto para los próximos **90 días calendario**.

La interfaz podrá ofrecer vistas 30/60/90 sin alterar la semántica.

## D-FORECAST-002 — El forecast no usa probabilidades monetarias ponderadas en el MVP

No se calcula:

`importe × probabilidad`

como si fuera caja esperada oficial.

Cada evento mantiene su importe completo y su clase de certeza.

Razón:

- mayor explicabilidad;
- menos falsa precisión;
- más fácil auditar por qué una fecha/proyección cambia.

---

# 14. Clases de certeza del forecast

Cada elemento del forecast pertenece a una clase explícita.

## FC-1 — Obligación confirmada

Ejemplos:

- Gasto pendiente;
- Comisión generada;
- Obligación fiscal;
- saldo a favor de cliente.

Importe confirmado.

## FC-2 — Derecho confirmado / cobro esperado

Ejemplo:

- saldo de una Venta confirmada todavía no cobrada.

El derecho está confirmado; el momento exacto del Cobro puede no estarlo.

## FC-3 — Estimación planificada

Ejemplos:

- Gasto recurrente previsto;
- IVA estimado.

## FC-4 — Evento condicional

Ejemplo:

- Comisión potencial que nacería si se cobra una Venta proyectada.

## D-FORECAST-003

Estas clases deben poder distinguirse visualmente y filtrarse en la UX.

---

# 15. Fecha de forecast

## Definición

Una obligación puede tener una fecha contractual y una fecha esperada operativa distintas.

Se introduce conceptualmente:

**fecha esperada de caja**

como dato de planificación.

No reemplaza:

- vencimiento;
- fecha de Cobro real;
- fecha de Pago real.

## R-FDATE-001 — CxC no vencida

Prioridad para fecha de entrada esperada:

1. fecha esperada de caja manual/operativa, si existe;
2. fecha de vencimiento de la Venta;
3. sin programar.

## R-FDATE-002 — CxC vencida

Una Venta vencida **no se proyecta automáticamente como Cobro hoy**.

Si no tiene nueva fecha esperada de Cobro:

- queda en “CxC vencida sin fecha”;
- no se suma a entradas fechadas del forecast base.

Esta es una política conservadora.

## R-FDATE-003 — CxC sin vencimiento

Queda fuera de la curva fechada hasta que tenga fecha esperada.

Debe aparecer en pendientes/revisión.

## R-FDATE-004 — Obligación confirmada no vencida

Prioridad para fecha de salida:

1. fecha esperada de Pago, si existe;
2. vencimiento;
3. sin fecha.

## R-FDATE-005 — Obligación confirmada vencida

Se considera exigible inmediatamente.

En el forecast se coloca en la fecha de corte actual si todavía está pendiente.

## R-FDATE-006 — Obligación confirmada sin fecha

Por prudencia:

- participa de Caja comprometida;
- en forecast se muestra como salida “sin programar”;
- la proyección debe advertir que existe compromiso no fechado.

La UI puede ofrecer una vista conservadora que lo aplique al día 0.

---

# 16. Entradas del forecast

## R-FIN-001 — CxC pendiente

Solo participa el saldo todavía no cobrado después de:

- Cobros asignados;
- anticipos aplicados;
- ajustes;
- incobrables;
- quitas.

## R-FIN-002 — No contar Cobros ya reales

Un Cobro confirmado ya está dentro de Caja actual y no vuelve a aparecer como entrada futura.

## R-FIN-003 — Saldos a favor de clientes aplicados a Venta no son futuros Cobros

El dinero ya existe en Caja actual.

Asignarlo reduce CxC pero no crea forecast de entrada.

## R-FIN-004 — Reintegros confirmados esperados

Si existe un derecho confirmado a un reintegro con fecha esperada:

- puede aparecer como entrada futura con su semántica propia;
- no se clasifica como Venta.

Ejemplos:

- SupplierRefund esperado confirmado;
- reintegro fiscal confirmado.

Si todavía es solo posibilidad, permanece como estimación y debe distinguirse.

---

# 17. Salidas del forecast

## R-FOUT-001 — Gastos confirmados

Usan el saldo pendiente de Pago.

## R-FOUT-002 — Comisiones generadas

Usan el saldo pendiente de Comisión.

## R-FOUT-003 — Obligaciones fiscales confirmadas

Usan saldo fiscal pendiente.

## R-FOUT-004 — Saldos a favor de clientes

Si existe fecha de devolución esperada, se proyectan como salida.

Si se espera aplicarlos a futuras Ventas en vez de devolverlos:

- permanecen como compromiso actual;
- no se genera salida futura automática.

## R-FOUT-005 — Gastos recurrentes previstos

Cada ocurrencia no materializada genera salida estimada en su fecha esperada.

## R-FOUT-006 — IVA estimado

Genera salida estimada solo por el importe positivo reservado y en la fecha de pago esperada cuando sea conocida.

## R-FOUT-007 — Comisiones potenciales

Para cada Cobro esperado de Venta:

1. se calcula el incremento de Comisión que produciría;
2. se incorpora como salida condicional del forecast.

### Política MVP

La reserva condicional se ubica en la **misma fecha esperada del Cobro**.

Razón: ofrece una proyección conservadora de caja neta posterior al ingreso sin introducir todavía reglas de calendario de pago de Comisiones.

La futura configuración puede separar fecha de generación y fecha esperada de pago.

---

# 18. Reglas anti-doble contabilización del forecast

## INV-FC-001 — Real sustituye futuro

Cuando ocurre un Movimiento de caja real:

- deja de participar su previsión equivalente;
- pasa a Caja actual.

## INV-FC-002 — Gasto materializado sustituye ocurrencia recurrente

Nunca se restan ambos.

## INV-FC-003 — Obligación fiscal confirmada sustituye estimación equivalente

La estimación del mismo período/concepto deja de restarse.

## INV-FC-004 — Comisión generada sustituye Comisión potencial correspondiente

No se mantienen simultáneamente ambas por la misma porción de Venta.

## INV-FC-005 — Cobro parcial reduce forecast de CxC

Solo queda proyectado el saldo pendiente.

## INV-FC-006 — Pago parcial reduce forecast de obligación

Solo queda proyectado el saldo pendiente.

## INV-FC-007 — Transferencias internas no cambian forecast consolidado

Sí pueden cambiar forecast por Cuenta.

## INV-FC-008 — Refund real sustituye devolución prevista

No se resta dos veces.

---

# 19. Fórmula de forecast

A una fecha futura `T`:

`Caja proyectada(T) = Caja actual`
`+ Σ entradas futuras incluidas hasta T`
`- Σ salidas confirmadas futuras incluidas hasta T`
`- Σ salidas estimadas incluidas hasta T`
`- Σ reservas condicionales incluidas hasta T`

Cada término debe poder expandirse en operaciones concretas.

## R-FC-001

La curva de forecast no puede contener un importe que no sea trazable a:

- una operación;
- una posición derivada;
- una estimación;
- una configuración de recurrencia.

## R-FC-002

La agrupación visual por día/semana/mes no altera la fecha económica de cada evento.

---

# 20. Forecast base y lectura conservadora

## D-FORECAST-004 — Un único forecast base en MVP

Para no sobrearquitectar, el MVP no tendrá un motor de escenarios arbitrarios.

Tendrá:

### Forecast base

Incluye:

- CxC fechada;
- obligaciones confirmadas;
- recurrentes previstas;
- impuestos estimados;
- Comisiones potenciales ligadas a Cobros previstos.

### Señales conservadoras

Se muestran aparte:

- CxC vencida sin nueva fecha;
- CxC sin fecha;
- obligaciones sin fecha;
- diferencias de conciliación;
- movimientos sin clasificar.

## Consecuencia

El usuario ve qué no está dentro de la curva, evitando falsa seguridad.

---

# 21. Conciliación: definición operativa

La Conciliación relaciona representaciones distintas de una misma realidad o de realidades que deben vincularse.

Se distinguen tres familias.

## 21.1 Conciliación documental

Ejemplos:

- Venta ↔ Factura emitida;
- Gasto ↔ Factura recibida;
- Nota de crédito ↔ Factura/Venta/Gasto.

## 21.2 Conciliación monetaria

Ejemplos:

- Cobro manual ↔ movimiento bancario;
- Pago manual ↔ movimiento bancario;
- Transferencia ↔ movimientos de origen/destino.

## 21.3 Imputación económica

Ejemplos:

- Cobro ↔ Venta(s);
- Pago ↔ Gasto(s);
- Pago ↔ Comisión(es);
- Pago ↔ Obligación(es) fiscal(es).

La Imputación se ejecuta mediante Allocation y no debe confundirse con la decisión de Conciliación.

---

# 22. Compatibilidad mínima de candidatos

## R-RECNC07-001 — Dirección monetaria compatible

Un Movimiento entrante no puede conciliarse como Pago saliente.

Un Movimiento saliente no puede conciliarse como Cobro entrante.

## R-RECNC07-002 — Moneda compatible

En MVP, al existir una única moneda base, importes candidatos deben expresarse en esa moneda.

## R-RECNC07-003 — Cuenta compatible

Para conciliación de una evidencia bancaria con un Movimiento de caja, la Cuenta financiera debe ser la misma o existir una corrección explícita.

## R-RECNC07-004 — Importe

### Match monetario simple

El importe debe coincidir exactamente a la precisión de la moneda.

### Match parcial

Puede proponerse cuando el importe puede asignarse válidamente sin superar:

- origen disponible;
- saldo de destino.

### Diferencia

Si los importes no son compatibles, queda como candidato con diferencia únicamente cuando existe una explicación plausible:

- comisión bancaria;
- agrupación;
- devolución parcial;
- documento correctivo.

No se fuerza un match.

## R-RECNC07-005 — Fecha

La fecha es una señal de ranking, no una prueba única de identidad.

La búsqueda automática puede priorizar candidatos próximos en fecha, pero una referencia externa fuerte puede justificar una distancia mayor.

## R-RECNC07-006 — Contraparte

Cliente/proveedor/titular compatible aumenta la confianza, pero su ausencia no invalida necesariamente un Movimiento real.

## R-RECNC07-007 — Referencias

Se consideran señales fuertes:

- número de Factura;
- referencia bancaria;
- ID externo;
- texto estructurado;
- identificador de transferencia.

---

# 23. Ranking de conciliaciones

## D-RECNC-001 — El MVP utiliza ranking explicable, no decisión opaca

Una propuesta de conciliación debe poder decir por qué fue sugerida.

Factores posibles:

- importe;
- fecha;
- cuenta;
- contraparte;
- referencia;
- documento;
- saldos abiertos compatibles;
- historial de relaciones.

## D-RECNC-002 — Los umbrales numéricos de confianza se fijarán en CPY-BASE-11

Este documento define qué evidencia importa.

La política exacta de:

- score;
- umbral alto/medio/bajo;
- automatización futura;

pertenece a IA y políticas de confianza.

---

# 24. Confirmación humana

## R-RECNC07-008

En el MVP, una Conciliación financiera material propuesta automáticamente requiere confirmación humana.

Esto incluye:

- Factura ↔ Venta/Gasto;
- Movimiento ↔ Cobro/Pago;
- Cobro/Pago ↔ obligación cuando la imputación fue sugerida automáticamente.

## Excepción

La detección determinista de una referencia externa idéntica ya procesada puede bloquear duplicación por idempotencia sin considerarse una “conciliación financiera nueva”.

---

# 25. Conciliación parcial

## R-RECNC07-009

Una Conciliación puede generar una o varias Allocations parciales.

## R-RECNC07-010

El importe no cubierto permanece explícitamente:

- sin asignar;
- como saldo a favor;
- como saldo pendiente;
- o con diferencia.

## R-RECNC07-011

No se exige relación 1:1.

Debe soportarse:

- 1 Cobro → varias Ventas;
- 1 Pago → varias obligaciones;
- varias Facturas → 1 Venta;
- 1 Factura → varias Ventas/Gastos cuando corresponda.

---

# 26. Dinero sin imputar intencionalmente

Un Cobro/Pago sin imputar no siempre es un error.

## D-RECNC-003 — Posición intencional vs pendiente operativo

El usuario podrá confirmar que un importe no imputado representa legítimamente:

- anticipo/saldo a favor de cliente;
- anticipo/saldo a favor frente a proveedor.

Una vez confirmado ese significado:

- sigue técnicamente no imputado a una Venta/Gasto;
- pero deja de aparecer como “problema de conciliación urgente”.

## Consecuencia

La futura UX debe distinguir:

- **sin imputar pendiente de resolver**;
- **saldo a favor confirmado**.

---

# 27. Movimiento sin clasificar

## R-RECNC07-012

Un Movimiento real sin clasificar:

- afecta Caja actual;
- aparece en pendientes;
- no afecta CxC/CxP/Comisiones/Ventas/Gastos por sí solo.

## R-RECNC07-013

Clasificaciones posibles iniciales:

- Cobro;
- Pago;
- Transferencia;
- Retiro;
- Reembolso;
- Reversión;
- Ajuste de caja;
- otro tipo admitido por dominio.

## R-RECNC07-014

Clasificar un Movimiento no cambia nuevamente su importe monetario.

---

# 28. Conciliación de Cuenta financiera

## Definición

Una Cuenta está conciliada hasta una fecha `T` cuando la evidencia externa confiable disponible hasta `T` puede explicarse mediante los Movimientos registrados y el saldo calculado coincide con el saldo observado correspondiente.

## R-ACCREC-001

Condiciones mínimas:

1. movimientos externos incluidos o explícitamente resueltos;
2. duplicados identificados;
3. reversos procesados;
4. saldo calculado = saldo observado a la unidad mínima de moneda.

## R-ACCREC-002

Puede existir:

- Cuenta conciliada hasta 31/08;
- movimientos del 01/09 todavía pendientes.

La conciliación tiene fecha de corte.

## R-ACCREC-003

Una Cuenta no se considera completamente conciliada solo porque el saldo final coincide si existen movimientos duplicados/omitidos que se compensan entre sí.

Debe existir trazabilidad a nivel de movimientos.

---

# 29. Métricas de calidad de conciliación

El Dashboard/operación futura podrá derivar:

## Movimientos sin clasificar

Cantidad e importe absoluto.

## Cobros sin imputar pendientes

Cantidad e importe.

## Pagos sin imputar pendientes

Cantidad e importe.

## Facturas sin asignar

Cantidad e importe.

## Diferencias abiertas

Cantidad e importe.

## Cuentas con diferencia de saldo

Cantidad y diferencia total.

## Antigüedad del pendiente más antiguo

Días desde que quedó pendiente.

## D-RECNC-004

Estas métricas son operativas y no deben mezclarse con KPIs económicos como Vendido o Gasto.

---

# 30. Cola de conciliación

CPY-BASE-05 estableció la necesidad de una cola operativa.

CPY-BASE-07 define qué debe alimentar esa cola.

## Prioridad crítica

- diferencia de saldo de Cuenta;
- potencial duplicado de dinero;
- reversión bancaria no resuelta;
- movimiento de importe material sin clasificar.

## Prioridad alta

- Cobro/Pago sin imputar pendiente;
- Factura con diferencia;
- Conciliación monetaria propuesta.

## Prioridad normal

- Factura sin asignar;
- Documento sin vincular;
- CxC vencida sin fecha esperada;
- obligación sin fecha de Pago;
- ocurrencia recurrente en revisión;
- Propuesta IA pendiente.

## D-RECNC-005

La prioridad no modifica la verdad financiera; organiza trabajo.

---

# 31. Cómo interactúan Caja y Conciliación

## INV-CASHREC-001

Conciliar no mueve Caja.

## INV-CASHREC-002

Importar un Movimiento real sí mueve Caja aunque esté sin clasificar.

## INV-CASHREC-003

Un duplicado lógico eliminado de cálculos corrige Caja registrada porque nunca existieron dos realidades monetarias.

No requiere Movimiento compensatorio ficticio.

## INV-CASHREC-004

Una diferencia real entre banco y ControlPyme requiere:

- movimiento faltante;
- reversión;
- o CashAdjustment.

## INV-CASHREC-005

No se puede cerrar una diferencia inventando una Venta/Gasto.

---

# 32. Cómo interactúan Forecast y Conciliación

## R-FCREC-001

Un Movimiento real clasificado como Cobro sustituye el forecast del saldo de Venta correspondiente cuando se imputa.

## R-FCREC-002

Un Movimiento real todavía sin imputar no reduce automáticamente forecast de CxC.

## R-FCREC-003

Un Payment real no imputado no reduce automáticamente forecast de obligaciones específicas.

## R-FCREC-004

La conciliación mejora precisión del forecast, pero no debe falsificar saldos para hacer que la proyección “se vea bien”.

---

# 33. Ajustes y forecast

## R-FCADJ-001 — Ajuste económico

Modifica las posiciones futuras asociadas desde su fecha efectiva.

Ejemplos:

- quita reduce CxC proyectada;
- incobrable elimina esa porción de entradas futuras;
- reducción de Gasto disminuye salidas futuras.

## R-FCADJ-002 — MonetaryReversal

Modifica Caja actual cuando el movimiento compensatorio ya ocurrió y reabre la posición correspondiente para forecast.

## R-FCADJ-003 — Refund

Cuando se realiza:

- pasa de salida prevista/compromiso a Movimiento real;
- deja de restarse como futuro.

---

# 34. Ejemplo integral de caja y compromiso

Supuestos:

Caja por cuentas:

- Banco A: 2.000.000
- Banco B: 500.000
- Efectivo: 100.000

`Caja actual = 2.600.000`

Compromisos confirmados:

- Gastos pendientes: 700.000
- Comisiones generadas: 120.000
- Obligación fiscal confirmada: 300.000
- saldo a favor de clientes: 80.000

`Caja comprometida = 1.200.000`

`Caja libre confirmada = 2.600.000 - 1.200.000 = 1.400.000`

Reservas próximas 30d:

- recurrentes previstas: 250.000
- IVA estimado no confirmado: 150.000

`Reservas estimadas = 400.000`

`Caja libre estimada 30d = 1.000.000`

CxC futura de 1.500.000 no se suma a esa Caja libre.

Aparece únicamente en forecast.

---

# 35. Ejemplo integral de forecast

Caja actual: 1.000.000

Próximos eventos:

Día 5:
- Cobro esperado Venta A: +500.000
- Comisión potencial asociada: -50.000

Día 10:
- Gasto confirmado: -300.000

Día 20:
- Gasto recurrente previsto: -100.000

Día 25:
- IVA estimado: -120.000

Proyección:

Inicio:
`1.000.000`

Día 5:
`1.450.000`

Día 10:
`1.150.000`

Día 20:
`1.050.000`

Día 25:
`930.000`

Si el Cobro del Día 5 no ocurre y pasa a vencido sin nueva fecha:

- desaparece de la curva fechada base;
- también desaparece su Comisión potencial asociada;
- ambos quedan como riesgo/pendiente.

---

# 36. Ejemplo de CxC vencida

Venta:

- saldo pendiente: 400.000;
- vencimiento: 25/08;
- fecha de corte: 31/08;
- sin nueva promesa de pago.

Resultado:

- CxC: 400.000;
- vencida: 400.000;
- no se proyecta automáticamente +400.000 el 31/08;
- aparece “Vencida sin fecha esperada”.

Si el administrador informa:

“Cliente promete pagar el 10/09”

entonces:

- vencimiento contractual sigue siendo 25/08;
- fecha esperada de caja pasa a 10/09;
- forecast proyecta +400.000 el 10/09;
- la Venta sigue identificada como vencida hasta que se cobre.

---

# 37. Ejemplo de saldo observado distinto

Saldo calculado Banco A:

`1.250.000`

Saldo observado según extracto al 31/08 18:00:

`1.300.000`

Diferencia:

`+50.000`

ControlPyme muestra:

- Caja registrada Banco A: 1.250.000
- Saldo observado: 1.300.000
- Diferencia: +50.000
- Estado: requiere conciliación

No modifica automáticamente la Caja registrada.

Al importar un Movimiento entrante faltante de 50.000:

- Caja registrada pasa a 1.300.000;
- diferencia pasa a 0;
- el Movimiento puede continuar Sin clasificar hasta determinar su origen.

---

# 38. Decisiones de esta etapa

## D-CASH-005 — Caja comprometida incluye todo compromiso confirmado pendiente

**Alternativa:** considerar solo próximos 30 días.

**Decisión:** el total comprometido utiliza todas las obligaciones confirmadas.

**Razón:** expresa cuánto del dinero ya tiene destino económico.

**Consecuencia:** la fecha se analiza en forecast, no se utiliza para decidir si una obligación “existe”.

---

## D-CASH-006 — Caja libre estimada no suma cobros futuros

**Decisión:** parte de la Caja actual y resta compromisos/reservas.

**Razón:** evita llamar “disponible” a dinero todavía no cobrado.

---

## D-CASH-007 — Reservas estimadas usan horizonte de 30 días

**Decisión:** gastos recurrentes e impuestos estimados próximos utilizan 30 días para la métrica de Caja libre estimada.

**Riesgo:** empresas con ciclos más largos pueden querer otro horizonte.

**Mitigación:** permitir vistas futuras 30/60/90 sin cambiar el modelo.

---

## D-FORECAST-005 — Forecast base de 90 días

**Decisión:** 90 días como horizonte operativo por defecto.

**Razón:** equilibrio entre corto plazo y visibilidad suficiente para una PYME sin construir planificación anual compleja.

---

## D-FORECAST-006 — CxC vencida sin promesa no entra en curva fechada

**Decisión:** política conservadora.

**Razón:** asumir “entra hoy” inflaría artificialmente la caja proyectada.

---

## D-FORECAST-007 — Obligaciones vencidas sí se consideran inmediatas

**Decisión:** política asimétrica y prudente:

- ingreso vencido sin nueva fecha: no asumir;
- pago vencido: considerar exigible ahora.

---

## D-FORECAST-008 — Comisión potencial viaja con Cobro esperado

**Decisión:** en MVP se reserva en la misma fecha del Cobro proyectado.

**Razón:** evita sobreestimar caja neta posterior a una Venta cobrada sin introducir todavía calendario complejo de liquidación a vendedores.

---

## D-RECNC-006 — Saldo a favor confirmado puede estar “resuelto” aunque no esté imputado

**Decisión:** no todo importe sin Allocation debe permanecer como error operativo.

**Consecuencia:** la UX deberá diferenciar saldo a favor legítimo de pendiente de imputación.

---

## D-CASH-008 — Saldo calculado es la cifra oficial explicable

**Decisión:** un saldo observado distinto no sustituye automáticamente la Caja actual.

**Razón:** toda cifra oficial debe poder explicarse con Movimientos.

---

# 39. Refinamientos al modelo conceptual

CPY-BASE-07 agrega o formaliza conceptualmente:

- `incluida_en_caja` como propiedad independiente de actividad de Cuenta;
- **Saldo observado** como evidencia externa, no fuente silenciosa del saldo;
- **Diferencia de conciliación**;
- **fecha esperada de caja** como dato de planificación;
- clases de certeza de forecast;
- estado operativo distinguible entre:
  - sin imputar pendiente;
  - saldo a favor confirmado.

No implica todavía una decisión de estructura de tablas.

---

# 40. Invariantes finales del bloque

## INV-CF-001

`Caja actual = Σ saldos calculados de cuentas incluidas`.

## INV-CF-002

Caja comprometida nunca suma estimaciones.

## INV-CF-003

Caja libre estimada nunca suma CxC futura.

## INV-CF-004

Un evento real no puede coexistir en forecast con su previsión equivalente.

## INV-CF-005

Toda proyección debe identificar su clase de certeza.

## INV-CF-006

Una diferencia de saldo externo nunca se corrige por sobrescritura silenciosa.

## INV-CF-007

Una conciliación no mueve dinero.

## INV-CF-008

Un Movimiento real sin clasificar sí participa de Caja.

## INV-CF-009

Transferencias propias tienen efecto consolidado cero.

## INV-CF-010

Un saldo a favor de cliente forma parte de compromisos aunque todavía no tenga Refund previsto.

## INV-CF-011

Un anticipo a proveedor no vuelve a restarse de Caja comprometida porque el dinero ya salió.

## INV-CF-012

La curva de forecast puede contener importes negativos; no debe truncarse.

---

# 41. Impacto esperado en UX posterior

Sin definir todavía pantallas, esta etapa implica que el producto necesitará representar claramente:

- saldo por Cuenta;
- Caja actual;
- Caja comprometida;
- Caja libre confirmada;
- Caja libre estimada 30d;
- saldo observado y diferencia;
- detalle explicativo de cada métrica;
- forecast 90d;
- clases de certeza;
- CxC vencida sin fecha;
- obligaciones sin fecha;
- cola de conciliación;
- movimientos sin clasificar;
- anticipos/saldos a favor;
- cuentas conciliadas hasta una fecha.

Estas necesidades alimentarán CPY-BASE-08 y CPY-BASE-09.

---

# 42. Criterio de cierre

CPY-BASE-07 se considera cerrado cuando es posible responder de forma determinista:

1. qué significa Caja actual;
2. qué cuentas participan;
3. cómo se calcula cada saldo;
4. qué significa Caja comprometida;
5. qué diferencia compromiso de reserva;
6. cómo se calcula Caja libre confirmada;
7. cómo se calcula Caja libre estimada;
8. cuál es el horizonte utilizado;
9. qué entra y qué no entra en forecast;
10. cómo se fechan CxC/CxP;
11. qué sucede con vencidos sin nueva fecha;
12. cómo se evita doble forecast;
13. qué significa conciliar una Cuenta;
14. cómo tratar saldos observados diferentes;
15. qué pendientes alimentan la cola operativa;
16. cuándo un saldo no imputado puede considerarse legítimamente resuelto.

La siguiente etapa es **CPY-BASE-08 — Arquitectura de información y navegación**.

<!-- END CPY-BASE-07 v0.1 -->


---

## FUENTE CPY-BASE-08 v0.1

**Archivo original:** `08_arquitectura_informacion_navegacion_v0.1.md`

<!-- BEGIN CPY-BASE-08 v0.1 -->

# ControlPyme AI — Arquitectura de información y navegación

**Documento:** CPY-BASE-08
**Versión:** 0.1
**Estado:** Cerrado para baseline inicial
**Fecha:** 2026-08-31
**Dependencias:** CPY-BASE-01 a CPY-BASE-07

---

# 1. Objetivo

Definir la arquitectura de información de la aplicación web de ControlPyme AI antes de especificar visualmente cada pantalla.

Este documento fija:

* módulos y submódulos;
* menú y jerarquía de navegación;
* vistas principales;
* relaciones entre secciones;
* información accesible desde cada módulo;
* navegación entre objetos relacionados;
* accesos transversales;
* estructura de Revisión;
* comportamiento general según actor.

No define todavía:

* layout visual;
* componentes;
* colores, tipografía o espaciado;
* diseño responsive detallado;
* URLs técnicas;
* frontend;
* APIs;
* arquitectura técnica.

Estos puntos corresponden principalmente a CPY-BASE-09 y CPY-BASE-13.

---

# 2. Principios de arquitectura de información

## D-IA-001 — Navegar por trabajo y preguntas, no por tablas

La aplicación no replica literalmente el modelo de dominio en el menú.

La navegación debe ayudar a responder:

1. ¿Cómo está la empresa?
2. ¿Qué requiere atención?
3. ¿Qué vendimos, facturamos y cobramos?
4. ¿Qué gastamos y pagamos?
5. ¿Cuánto dinero real existe y dónde?
6. ¿Qué va a pasar con la caja?
7. ¿Qué debemos en comisiones e impuestos?
8. ¿Qué retiraron los socios?
9. ¿Qué evidencia respalda cada operación?
10. ¿Por qué cada cifra tiene ese valor?

---

## D-IA-002 — Tres niveles funcionales

### Situación y trabajo

* Inicio
* Revisión

### Dominios operativos

* Ventas
* Gastos
* Caja
* Forecast
* Comisiones
* Impuestos
* Socios

### Soporte y administración

* Documentos
* Configuración

---

## D-IA-003 — Revisión es navegación de primer nivel

La cola operativa no se oculta dentro de Caja, Documentos o Dashboard.

Existirá una sección principal denominada **Revisión**.

Revisión representa trabajo pendiente, no una nueva fuente de verdad financiera.

---

## D-IA-004 — Un objeto tiene un único detalle canónico

Una Venta puede abrirse desde:

* Inicio;
* Revisión;
* lista de Ventas;
* Cliente;
* Factura;
* Cobro;
* Forecast;
* búsqueda.

Todos los accesos conducen al mismo detalle conceptual.

La regla aplica también a Factura, Cobro, Gasto, Pago, Cuenta, Movimiento, Comisión, Obligación fiscal, Retiro, Documento, Conciliación y Propuesta IA.

---

## D-IA-005 — Navegación relacional explícita

Las relaciones importantes deben poder recorrerse directamente.

Ejemplos:

`Venta → Factura → Cobro → Movimiento → Cuenta`

`Cobro → Venta → Comisión → Pago de Comisión`

`Gasto → Factura → Pago → Movimiento`

`Documento → interpretación → operación`

`Cuenta → Movimiento → operación que lo explica`

El usuario no debe reconstruir manualmente estas relaciones mediante búsquedas.

---

## D-IA-006 — Todo KPI material tiene drill-down

Una cifra financiera importante debe permitir abrir las operaciones que la explican.

Ejemplos:

`CxC vencida → Ventas/CxC filtradas por vencidas`

`Caja comprometida → obligaciones que componen el compromiso`

`IVA estimado → Facturas que forman la estimación`

`Movimientos sin clasificar → Revisión filtrada`

---

## D-IA-007 — Certeza siempre visible

La arquitectura debe permitir distinguir:

* Confirmado;
* Estimado;
* Propuesto.

Una vista que combine distintas clases de certeza debe indicarlo explícitamente.

---

## D-IA-008 — Documentos es transversal, no el centro del producto

Documentos permitirá localizar evidencia globalmente.

Pero una Venta, Gasto, Cobro, Pago u otra operación debe mostrar directamente los documentos que la respaldan.

No debe ser necesario navegar primero al archivo documental para comprender una operación.

---

## D-IA-009 — Excepciones no generan proliferación de módulos

No existirán módulos principales independientes para:

* EconomicAdjustment;
* Refund;
* MonetaryReversal;
* CashAdjustment;
* CommissionAdjustment;
* incobrables;
* notas de crédito;
* rectificaciones.

Serán accesibles desde:

* la operación afectada;
* Caja cuando tengan efecto monetario;
* Revisión cuando requieran intervención;
* búsqueda;
* historial.

---

## D-IA-010 — Navegación sensible al rol

El usuario ve únicamente los módulos correspondientes a su alcance.

Información sensible no debe aparecer simplemente deshabilitada a actores que no deben acceder a ella.

---

## D-IA-011 — Búsqueda global

Debe poder localizar objetos autorizados mediante:

* cliente;
* proveedor;
* vendedor;
* socio;
* número de factura;
* referencia bancaria;
* descripción;
* importe;
* identificador;
* documento.

El resultado abre siempre el detalle canónico.

---

## D-IA-012 — Captura rápida transversal

Usuarios autorizados podrán iniciar rápidamente:

* Nueva Venta;
* Nuevo Gasto;
* Registrar Cobro;
* Registrar Pago;
* Transferencia entre cuentas;
* Registrar Retiro;
* Cargar Documento;
* Registrar Obligación fiscal;
* Importar Movimientos.

Correcciones, reversos y ajustes materiales no se ofrecerán como acciones rápidas globales: requieren contexto.

---

# 3. Mapa global

```text
ControlPyme AI
│
├── Inicio
├── Revisión
│
├── Ventas
│   ├── Resumen
│   ├── Ventas
│   ├── Cuentas por cobrar
│   ├── Facturas emitidas
│   ├── Cobros
│   └── Clientes
│
├── Gastos
│   ├── Resumen
│   ├── Gastos
│   ├── Cuentas por pagar
│   ├── Facturas recibidas
│   ├── Pagos
│   ├── Recurrentes
│   └── Proveedores
│
├── Caja
│   ├── Resumen
│   ├── Cuentas
│   ├── Movimientos
│   ├── Transferencias
│   └── Conciliación de cuentas
│
├── Forecast
│   ├── Proyección
│   ├── Entradas esperadas
│   ├── Salidas esperadas
│   └── Sin fecha / fuera de curva
│
├── Comisiones
│   ├── Resumen
│   ├── Pendientes
│   ├── Pagadas
│   ├── Por vendedor
│   └── Ajustes
│
├── Impuestos
│   ├── Resumen
│   ├── Estimaciones
│   ├── Obligaciones
│   └── Pagos
│
├── Socios
│   ├── Resumen
│   ├── Retiros
│   └── Socios
│
├── Documentos
│   ├── Todos
│   ├── Sin vincular
│   └── Con incidencias
│
└── Configuración
    ├── Empresa
    ├── Fiscal / IVA
    ├── Usuarios y acceso
    ├── Vendedores
    ├── Cuentas financieras
    ├── Categorías
    └── Gastos recurrentes
```

La representación visual concreta del menú se define en CPY-BASE-09.

---

# 4. Inicio

## Propósito

Responder:

> ¿Cómo está la empresa hoy?

Inicio es una vista de situación, no una bandeja de trabajo.

## Debe hacer accesible

### Caja

* saldo por cuenta;
* Caja actual;
* Caja comprometida;
* Caja libre confirmada;
* Caja libre estimada · 30 días;
* cuentas con diferencia.

### Ventas

* vendido;
* facturado;
* pendiente de facturar;
* cobrado;
* pendiente de cobrar;
* vencido.

### Gastos

* gasto del período;
* pendiente de pago;
* vencido;
* próximos pagos;
* categorías principales.

### Impuestos

* estimaciones;
* obligaciones confirmadas;
* próximos vencimientos.

### Comisiones

* generadas;
* pendientes;
* pagadas;
* desglose por vendedor.

### Socios

* retiros del período.

### Forecast

* Caja proyectada;
* entradas esperadas;
* salidas esperadas;
* alertas de cobertura.

### Calidad operativa

Solo como resumen:

* pendientes críticos;
* diferencias de cuenta;
* movimientos sin clasificar;
* propuestas pendientes.

## D-IA-013 — Inicio no duplica listas

Cada métrica abre el módulo propietario con el filtro correspondiente.

---

# 5. Revisión

## Propósito

Responder:

> ¿Qué necesita intervención humana?

Es la bandeja operativa transversal.

## Dinero y cuentas

* diferencia saldo observado/calculado;
* potencial duplicado monetario;
* reversión bancaria pendiente;
* movimiento sin clasificar;
* transferencia con diferencia.

## Conciliación e imputación

* Cobro sin imputar pendiente;
* Pago sin imputar pendiente;
* conciliación propuesta;
* Factura con diferencia;
* Factura sin asignar.

## Documentos e IA

* Propuesta IA pendiente;
* Documento sin vincular;
* error de procesamiento;
* conflicto de extracción;
* potencial duplicado documental.

## Vencimientos y planificación

* CxC vencida sin fecha esperada;
* obligación sin fecha esperada de Pago;
* ocurrencia recurrente en revisión;
* operación sin vencimiento cuando debería tenerlo.

## Prioridad

* Crítica
* Alta
* Normal

La prioridad organiza trabajo; no modifica la verdad financiera.

## D-IA-014 — Revisión referencia, no duplica

Un pendiente debe llevar al objeto canónico o a su contexto de resolución.

## D-IA-015 — Sin imputar no siempre significa pendiente

Un Cobro o Pago confirmado como saldo a favor legítimo puede seguir técnicamente sin Allocation y desaparecer de la cola de problemas.

---

# 6. Ventas

## Resumen

Profundiza en el ciclo comercial:

* vendido;
* facturado;
* pendiente de facturar;
* CxC;
* vencido;
* cobrado;
* clientes principales;
* vendedores;
* pendientes relevantes.

## Ventas

Lista de hechos comerciales confirmados e históricos.

Filtros combinables:

* período económico;
* cliente;
* vendedor;
* facturación;
* cobro;
* vencimiento;
* revisión;
* vida/corrección.

## Cuentas por cobrar

Vista derivada.

Debe responder:

* quién debe;
* cuánto;
* qué está vencido;
* qué está parcialmente cobrado;
* fecha esperada;
* qué no tiene fecha.

## D-IA-016

CxC no se presenta como un registro editable independiente de Venta.

## Facturas emitidas

Debe hacer accesible:

* factura;
* cliente;
* emisión;
* neto;
* IVA;
* total;
* Venta(s) documentada(s);
* asignado/no asignado;
* diferencias;
* Documento;
* impacto fiscal.

## Cobros

Debe distinguir:

* imputado;
* parcialmente imputado;
* sin imputar pendiente;
* saldo a favor confirmado.

Desde Cobro:

`Cobro → Movimiento → Cuenta`

`Cobro → Cliente`

`Cobro → Venta(s)`

`Cobro → Comisión(es)`

`Cobro → Evidencia/Conciliación`

## Clientes

Ficha financiera operativa, no CRM.

Incluye:

* Ventas;
* CxC;
* vencidos;
* Facturas;
* Cobros;
* saldos a favor;
* evidencia relacionada.

---

# 7. Gastos

## Resumen

* gasto;
* CxP;
* vencido;
* próximos pagos;
* categorías;
* proveedores;
* recurrentes;
* pendientes.

## Gastos

Lista de obligaciones económicas.

Filtros:

* período;
* proveedor;
* categoría;
* documentación;
* pago;
* vencimiento;
* recurrente;
* revisión;
* vida/corrección.

## Cuentas por pagar

Vista derivada:

* proveedor;
* saldo;
* vencimiento;
* fecha esperada;
* pago parcial;
* obligaciones sin fecha.

## Facturas recibidas

Debe hacer accesible:

* proveedor;
* emisión;
* neto/IVA/total;
* IVA computable;
* Gasto(s) relacionados;
* asignado/no asignado;
* diferencias;
* Documento.

## Pagos

Debe distinguir:

* imputado;
* parcialmente imputado;
* sin imputar pendiente;
* anticipo/saldo a favor confirmado.

Desde Pago:

`Pago → Movimiento → Cuenta`

`Pago → Gasto(s)`

`Pago → Comisión(es)`

`Pago → Obligación(es) fiscal(es)`

`Pago → Evidencia/Conciliación`

## Recurrentes

Debe separar:

### Regla

* activa/inactiva;
* frecuencia;
* esperado;
* proveedor;
* categoría.

### Ocurrencia

* prevista;
* requiere revisión;
* materializada;
* omitida.

Una ocurrencia materializada enlaza al Gasto definitivo.

## Proveedores

Ficha financiera operativa:

* Gastos;
* CxP;
* vencidos;
* Facturas;
* Pagos;
* anticipos;
* documentos.

---

# 8. Caja

## Propósito

Responder:

> ¿Qué dinero real existe, dónde y por qué?

Es el módulo monetario canónico.

## Resumen

* Caja actual;
* Caja comprometida;
* Caja libre confirmada;
* Caja libre estimada 30d;
* saldo por Cuenta;
* saldo observado;
* diferencias;
* movimientos sin clasificar;
* conciliación por Cuenta.

## Cuentas

Debe mostrar:

* Cuenta;
* tipo;
* activa/inactiva;
* incluida/excluida de Caja;
* saldo calculado;
* saldo observado;
* fecha de observación;
* diferencia;
* conciliada hasta fecha.

## Movimientos

Libro operativo de dinero real.

Filtros:

* Cuenta;
* fecha monetaria;
* entrada/salida;
* clasificación;
* conciliación;
* contraparte;
* origen;
* tipo.

Tipos accesibles:

* Cobro;
* Pago;
* Transferencia;
* Retiro;
* Refund;
* MonetaryReversal;
* CashAdjustment;
* saldo inicial;
* sin clasificar.

## Transferencias

Debe mostrar:

* origen;
* destino;
* importe;
* fecha;
* movimiento saliente;
* movimiento entrante;
* completa/parcial/con diferencia;
* comisión bancaria relacionada.

## Conciliación de cuentas

Por Cuenta y fecha de corte:

* saldo calculado;
* saldo observado;
* diferencia;
* movimientos pendientes;
* duplicados;
* reversos;
* último corte conciliado.

## D-IA-017 — Caja y Revisión no duplican función

Caja muestra toda la historia monetaria.

Revisión muestra solamente aquello que requiere intervención.

---

# 9. Forecast

## Propósito

Responder:

> ¿Cómo evolucionará la Caja si ocurren los eventos futuros conocidos o estimados?

## Proyección

Forecast base de 90 días.

Lecturas:

* 30 días;
* 60 días;
* 90 días.

Cada evento debe enlazar a su origen.

## Entradas esperadas

Principalmente:

* CxC con fecha esperada válida;
* reintegros confirmados esperados.

No incluye Cobros ya reales.

## Salidas esperadas

* Gastos confirmados;
* Comisiones generadas;
* Obligaciones fiscales;
* recurrentes previstos;
* impuestos estimados;
* comisiones potenciales ligadas a Cobros previstos;
* devoluciones previstas.

Debe mostrar clase de certeza:

* confirmada;
* derecho confirmado;
* estimada;
* condicional.

## Sin fecha / fuera de curva

* CxC vencida sin nueva fecha;
* CxC sin fecha;
* obligación sin fecha;
* eventos fuera de horizonte.

## D-IA-018

Nada material queda oculto simplemente porque no puede incorporarse a la curva fechada.

---

# 10. Comisiones

## Resumen

* generadas;
* pendientes;
* pagadas;
* ajustes;
* por vendedor.

## Pendientes

Cada Comisión permite navegar a:

* Vendedor;
* Venta;
* Cobro origen;
* base neta;
* porcentaje congelado;
* importe;
* saldo;
* Pagos.

## Pagadas

Historial de obligaciones saldadas.

## Por vendedor

Agregación + acceso a ficha individual.

## Ajustes

CommissionAdjustments y saldos derivados de reversos/correcciones.

Comisiones pagadas históricamente nunca desaparecen.

---

# 11. Impuestos

## Resumen

* IVA débito estimado;
* IVA crédito estimado;
* IVA neto estimado;
* IVA potencial de Ventas pendientes de facturar;
* obligaciones confirmadas;
* próximos vencimientos;
* saldo fiscal a favor.

## Estimaciones

Drill-down a:

* Facturas emitidas;
* Facturas recibidas computables;
* Ventas pendientes de facturar.

## Obligaciones

* concepto;
* período;
* importe original;
* rectificaciones;
* saldo;
* vencimiento;
* Pagos;
* evidencia.

## Pagos

Pagos fiscales + Movimientos relacionados.

Nunca se presentan como Ventas ni como gasto operativo duplicado.

---

# 12. Socios

## Resumen

* retiros del período;
* por Socio;
* evolución histórica.

## Retiros

Desde cada Retiro:

* Socio;
* importe;
* fecha;
* Cuenta;
* Movimiento;
* evidencia;
* correcciones.

## Socios

Ficha básica + historial de Retiros.

No es un módulo societario completo.

---

# 13. Documentos

## Todos

Archivo global consultable.

Filtros:

* clasificación;
* procesamiento;
* vinculación;
* origen;
* fecha;
* contraparte;
* incidencia.

## Sin vincular

Artefactos todavía no asociados a una realidad financiera identificada.

## Con incidencias

* procesamiento fallido;
* extracción conflictiva;
* potencial duplicado;
* discrepancia;
* reemplazo/invalidación.

## D-IA-019 — Dos accesos, una identidad

Factura emitida:

`Ventas / Facturas emitidas`

y

`Documentos`

Factura recibida:

`Gastos / Facturas recibidas`

y

`Documentos`

Ambos accesos conducen al mismo objeto.

---

# 14. Configuración

## Empresa

* identidad;
* moneda base;
* identificación fiscal.

## Fiscal / IVA

* parámetros de IVA;
* parámetros del estimador fiscal.

## Usuarios y acceso

* usuarios;
* roles;
* estado de acceso.

No existe constructor genérico de permisos en MVP.

## Vendedores

* identidad;
* activo/inactivo;
* porcentaje para nuevas Ventas;
* Usuario asociado opcional.

Cambiar esta configuración no modifica snapshots históricos de Ventas.

## Cuentas financieras

* Cuenta;
* tipo;
* actividad;
* inclusión en Caja;
* saldo inicial y procedencia.

La operación diaria permanece en Caja.

## Categorías

Clasificaciones analíticas.

## Gastos recurrentes

Configuración de las reglas.

Las ocurrencias se gestionan en Gastos / Recurrentes.

---

# 15. Detalles canónicos

CPY-BASE-09 definirá su presentación visual. La arquitectura exige la siguiente información navegable.

## Venta

* datos económicos;
* Cliente;
* Vendedor;
* porcentaje congelado;
* fechas;
* facturación;
* Cobro;
* vencimiento;
* fecha esperada;
* CxC;
* Facturas;
* Cobros;
* Comisiones;
* ajustes;
* Documentos;
* Conciliaciones;
* historial.

## Factura

* tipo/dirección;
* datos estructurados;
* Documento;
* contraparte;
* asignaciones;
* diferencias;
* efecto fiscal;
* correctivos;
* historial.

## Cobro

* importe;
* fecha;
* Cliente;
* Cuenta;
* Movimiento;
* imputación;
* saldo a favor;
* Ventas;
* Comisiones;
* conciliación;
* evidencia;
* reversos/refunds;
* historial.

## Gasto

* proveedor;
* categoría;
* importes;
* fechas;
* CxP;
* documentación;
* Pagos;
* recurrencia;
* ajustes;
* evidencia;
* historial.

## Pago

* importe;
* fecha;
* Cuenta;
* Movimiento;
* contraparte;
* asignaciones;
* anticipo;
* obligaciones;
* reversos/reintegros;
* conciliación;
* evidencia;
* historial.

## Cuenta financiera

* saldo calculado;
* saldo observado;
* diferencia;
* inclusión en Caja;
* actividad;
* conciliada hasta;
* Movimientos;
* Transferencias;
* Ajustes;
* historial.

## Movimiento

* Cuenta;
* importe;
* dirección;
* fecha;
* fuente;
* clasificación;
* operación explicativa;
* conciliación;
* reversión/duplicado;
* evidencia;
* historial.

## Comisión

* Vendedor;
* Venta;
* Cobro;
* base;
* porcentaje;
* generado;
* saldo;
* Pagos;
* ajustes.

## Obligación fiscal

* período;
* concepto;
* importe;
* vencimiento;
* saldo;
* Pagos;
* rectificaciones;
* evidencia;
* estimación antecedente.

## Retiro

* Socio;
* importe;
* fecha;
* Cuenta;
* Movimiento;
* evidencia;
* correcciones.

## Documento

* artefacto;
* origen;
* procesamiento;
* clasificación;
* extracción IA;
* vínculos;
* conflictos;
* historial.

## Conciliación

* objetos;
* tipo;
* origen de propuesta;
* motivos;
* confianza;
* decisión;
* asignaciones;
* diferencias;
* correcciones.

## Propuesta IA

* entrada original;
* interpretación;
* confianza;
* correcciones humanas;
* decisión;
* objeto oficial resultante.

---

# 16. Objetos sin módulo principal

No tienen entrada principal permanente:

* Allocation;
* Reconciliation general;
* AIProposal general;
* EconomicAdjustment;
* Refund;
* MonetaryReversal;
* CashAdjustment;
* CommissionAdjustment;
* AuditEvent.

## D-IA-020

Deben seguir siendo accesibles mediante contexto, Revisión, Caja, búsqueda e historial.

---

# 17. Grafo de navegación financiera

## Ingresos

```text
Cliente
   ↓
Venta ↔ Factura emitida
   ↓
Cobro
   ↓
Movimiento
   ↓
Cuenta

Cobro
   ↓
Comisión
   ↓
Pago
   ↓
Movimiento
```

## Egresos

```text
Proveedor
   ↓
Gasto ↔ Factura recibida
   ↓
Pago
   ↓
Movimiento
   ↓
Cuenta
```

## Recurrentes

```text
Regla recurrente
   ↓
Ocurrencia
   ↓
Gasto
   ↓
Pago
```

## Fiscal

```text
Facturas
   ↓
Estimación
   ↓
Obligación fiscal confirmada
   ↓
Pago
   ↓
Movimiento
```

---

# 18. Contexto temporal

## D-IA-021 — Toda cifra financiera expresa período o corte

Debe ser claro el período de:

* Ventas;
* Facturación;
* Cobros;
* Gastos;
* Pagos;
* Caja;
* Comisiones;
* Impuestos;
* Retiros.

Forecast expresa horizonte.

Caja expresa fecha de corte.

## D-IA-022 — No existe un selector temporal global silencioso

Cada módulo utiliza el contexto temporal correspondiente.

No se debe asumir que “fecha” significa lo mismo para Venta, Factura y Cobro.

---

# 19. Navegación por actor

## Administrador

Acceso completo:

* Inicio;
* Revisión;
* Ventas;
* Gastos;
* Caja;
* Forecast;
* Comisiones;
* Impuestos;
* Socios;
* Documentos;
* Configuración.

## Operador administrativo

Acceso operativo por defecto:

* Inicio operativo;
* Revisión;
* Ventas;
* Gastos;
* Caja;
* Documentos.

Puede participar en Comisiones/Impuestos cuando el flujo operativo lo autorice.

No modifica:

* usuarios;
* parámetros estructurales;
* reglas de Comisión;
* configuración fiscal sensible.

Correcciones materiales quedan sujetas a la matriz final de permisos.

## Vendedor

Navegación limitada a:

* Mis Ventas;
* Mis Cobros;
* Mis Comisiones;
* Documentos relacionados;
* Nueva Venta.

No accede por defecto a:

* Caja global;
* Gastos;
* proveedores;
* impuestos;
* Socios;
* configuración;
* información de otros vendedores;
* Revisión financiera global.

## Socio / propietario

Perfil de lectura ejecutiva:

* Inicio;
* Caja;
* Forecast;
* Ventas;
* Gastos;
* Comisiones;
* Impuestos;
* Socios.

No participa necesariamente en Revisión, conciliación o configuración.

Un Socio que también sea Administrador obtiene las capacidades de Administrador.

---

# 20. Landing según actor

## D-IA-023

La entrada al sistema se adapta al alcance del actor.

### Administrador

Situación completa + calidad operativa.

### Operador

Trabajo operativo + pendientes.

### Vendedor

Sus Ventas, Cobros y Comisiones.

### Socio

Lectura ejecutiva.

---

# 21. Acciones y lugar natural

| Acción                   | Global | Lugar principal              |
| ------------------------ | -----: | ---------------------------- |
| Nueva Venta              |     Sí | Ventas                       |
| Nuevo Gasto              |     Sí | Gastos                       |
| Registrar Cobro          |     Sí | Venta / Cliente / Ventas     |
| Registrar Pago           |     Sí | Gasto / Gastos               |
| Cargar Documento         |     Sí | Documentos / operación       |
| Importar Movimientos     |     Sí | Caja                         |
| Transferencia            |     Sí | Caja                         |
| Retiro                   |  Admin | Socios / Caja                |
| Obligación fiscal        |  Admin | Impuestos                    |
| Ajuste de Caja           |     No | Cuenta / conciliación        |
| Reversión                |     No | Cobro/Pago/Movimiento        |
| Ajuste económico         |     No | operación afectada           |
| Corrección de Allocation |     No | relación afectada / Revisión |

## D-IA-024

Las acciones de corrección requieren contexto y no se ofrecen como shortcuts generales.

---

# 22. Separación entre vistas parecidas

## D-IA-025 — Venta y CxC

* Venta = hecho económico.
* CxC = posición derivada.

## D-IA-026 — Cobro/Pago y Movimiento

* Cobro/Pago = liquidación.
* Movimiento = realidad monetaria en una Cuenta.

## D-IA-027 — Factura y Documento

* Factura = interpretación estructurada.
* Documento = artefacto.

## D-IA-028 — Forecast y operación

Un evento del Forecast referencia una fuente; no se convierte en otra operación editable.

## D-IA-029 — Revisión y estado financiero

“Requiere revisión” organiza trabajo.

No reemplaza estados como Vencida, Parcialmente cobrada, Sin clasificar o Con diferencia.

---

# 23. Filtros multidimensionales

Los filtros deben respetar CPY-BASE-04.

Ejemplo Venta:

* facturación;
* cobro;
* vencimiento;
* revisión.

Ejemplo Gasto:

* documentación;
* pago;
* vencimiento;
* revisión.

Ejemplo Movimiento:

* dirección;
* clasificación;
* conciliación;
* Cuenta;
* tipo.

## D-IA-030

Los filtros de dimensiones distintas pueden combinarse.

---

# 24. Auditoría e historial

## D-IA-031 — Historial desde el objeto

Todo hecho financiero material debe permitir acceder a:

* qué cambió;
* cuándo;
* quién;
* canal;
* valor anterior;
* valor posterior;
* motivo;
* evidencia;
* propuesta IA;
* corrección/reemplazo.

## D-IA-032 — Auditoría es transversal

No se convierte en el recorrido operativo principal.

CPY-BASE-12 podrá definir capacidades administrativas globales adicionales de auditoría.

---

# 25. Qué no estará en el menú principal

* CRM;
* inventario;
* RR. HH.;
* nómina;
* contabilidad de partida doble;
* BI genérico;
* notas de crédito como módulo;
* reembolsos como módulo;
* reversos como módulo;
* ajustes como módulo;
* anticipos como módulo;
* conciliaciones como catálogo aislado;
* propuestas IA como catálogo aislado;
* auditoría como navegación operativa primaria.

---

# 26. Decisiones estructurales finales

## D-IA-033 — Inicio ≠ Revisión

Inicio explica la empresa.

Revisión organiza trabajo.

## D-IA-034 — Ventas contiene el ciclo de ingresos

`Venta + CxC + Factura emitida + Cobro + Cliente`

sin absorber Caja.

## D-IA-035 — Gastos contiene el ciclo de egresos

`Gasto + CxP + Factura recibida + Pago + Recurrente + Proveedor`

sin absorber Caja.

## D-IA-036 — Caja es módulo independiente

Necesita profundidad propia por:

* Cuentas;
* Movimientos;
* transferencias;
* conciliación;
* saldos observados;
* diferencias;
* ajustes.

## D-IA-037 — Forecast es módulo independiente

Tiene:

* horizonte;
* clases de certeza;
* eventos fechados;
* eventos sin fecha;
* reglas anti-doble contabilización.

## D-IA-038 — Comisiones e Impuestos permanecen separados

No se fusionan en un módulo genérico de “Obligaciones”.

## D-IA-039 — Socios permanece separado de Gastos

Retiro no es gasto operativo.

## D-IA-040 — Documentos es transversal y secundario

La evidencia acompaña a las operaciones.

---

# 27. Inventario que pasa a CPY-BASE-09

La especificación de pantallas deberá cubrir como mínimo:

1. shell global;
2. Inicio;
3. Revisión;
4. Ventas resumen;
5. lista Venta;
6. detalle Venta;
7. CxC;
8. Facturas emitidas;
9. detalle Factura;
10. Cobros;
11. detalle Cobro;
12. Clientes;
13. detalle Cliente;
14. Gastos resumen;
15. lista Gasto;
16. detalle Gasto;
17. CxP;
18. Facturas recibidas;
19. Pagos;
20. detalle Pago;
21. Recurrentes;
22. Proveedores;
23. Caja resumen;
24. Cuentas;
25. detalle Cuenta;
26. Movimientos;
27. detalle Movimiento;
28. Transferencias;
29. conciliación de Cuenta;
30. Forecast;
31. Comisiones;
32. detalle Comisión;
33. Impuestos;
34. Obligación fiscal;
35. Socios;
36. Retiros;
37. Documentos;
38. detalle Documento;
39. Configuración;
40. búsqueda global;
41. captura rápida;
42. estados vacíos;
43. estados de error;
44. estados de carga/procesamiento;
45. estados de revisión;
46. comportamiento según rol;
47. navegación entre objetos;
48. historial y evidencia contextual.

---

# 28. Criterio de cierre

CPY-BASE-08 queda cerrado porque ya es posible determinar:

* qué módulos existen;
* qué contiene cada módulo;
* qué información se consulta en cada lugar;
* dónde se trabaja lo pendiente;
* dónde reside la verdad monetaria;
* dónde se consulta la proyección;
* cómo se separan Ventas, Facturas y Cobros;
* cómo se separan Gastos, Facturas y Pagos;
* cómo se navega entre objetos relacionados;
* cómo se accede a documentos y evidencia;
* cómo se accede a excepciones;
* cómo se explican KPIs;
* cómo cambia la navegación según actor;
* qué elementos no necesitan módulo propio;
* qué pantallas deberán definirse en la siguiente etapa.

La siguiente etapa es:

**CPY-BASE-09 — Especificación de pantallas, estados de UI e interacciones web.**

<!-- END CPY-BASE-08 v0.1 -->


---

## FUENTE CPY-BASE-09 v0.1

**Archivo original:** `09_especificacion_pantallas_interacciones_web_v0.1.md`

<!-- BEGIN CPY-BASE-09 v0.1 -->

# ControlPyme AI — Especificación de pantallas e interacciones web

**Documento:** CPY-BASE-09  
**Versión:** 0.1  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-08-31  
**Dependencias:** CPY-BASE-01 a CPY-BASE-08

---

## 1. Objetivo

Definir funcionalmente la aplicación web de ControlPyme AI antes del diseño visual y de la implementación técnica.

Este documento fija:

* pantallas y vistas;
* propósito de cada vista;
* información mínima visible;
* acciones primarias y secundarias;
* confirmaciones financieras;
* filtros y estados;
* navegación entre objetos;
* comportamiento por rol;
* tratamiento de loading, error, vacío y procesamiento;
* reglas responsive funcionales;
* convenciones transversales de integridad financiera.

No define todavía:

* diseño visual final;
* tipografía, colores o espaciado;
* componentes concretos del design system;
* URLs técnicas;
* APIs;
* arquitectura de frontend/backend.

Claude Design podrá decidir la presentación visual siempre que respete los IDs y decisiones funcionales de esta baseline.

---

## 2. Principios globales de interacción

### D-UI-001 — Confirmación financiera explícita

Mientras un usuario completa un formulario, los datos son estado de interfaz y no verdad financiera. Las acciones materiales deben nombrar la operación: `Confirmar venta`, `Registrar cobro`, `Confirmar gasto`, `Registrar pago`, `Confirmar transferencia`, etc. Se evita `Guardar` como único CTA cuando exista impacto financiero.

### D-UI-002 — No existe optimismo visual sobre verdad financiera

La UI refleja una operación financiera como confirmada únicamente después de que el dominio la acepte. Durante el procesamiento debe existir un estado visible y deben bloquearse reintentos incompatibles.

### D-UI-003 — Página completa vs interacción contextual compacta

Se utiliza página completa para listas, resúmenes, detalles canónicos, conciliaciones complejas, Allocations múltiples, correcciones materiales y revisiones complejas. Interacciones simples —metadatos, fecha esperada, evidencia o confirmaciones menores— pueden resolverse mediante una interacción contextual compacta. La decisión modal/drawer pertenece al diseño visual.

### D-UI-004 — Las correcciones materiales son contextuales

No existen shortcuts globales para ajustes económicos, reversos, CashAdjustments o correcciones de Allocation. Se inician desde el hecho afectado.

### D-UI-005 — Toda operación monetaria muestra impacto antes de confirmar

La vista previa debe indicar de forma explícita qué Cuenta cambia, por cuánto, qué obligación o derecho se modifica y si el Movimiento ya existía. Si el dinero ya fue registrado, debe decir `Caja: sin cambio`.

### D-UI-006 — Estados multidimensionales

La interfaz no comprime la realidad financiera en un único `status`. Una Venta puede ser simultáneamente confirmada, facturada, parcialmente cobrada, vencida y requerir revisión.

### D-UI-007 — Certeza visible

`Confirmado`, `Estimado` y `Propuesto` deben distinguirse textual y visualmente, sin depender exclusivamente del color.

### D-UI-008 — Valores negativos visibles

Caja, Caja libre, Caja proyectada, diferencias y cobertura pueden ser negativas. La UI no las trunca ni las oculta.

---

## 3. Shell global

### SCR-GLOBAL-001 — Shell principal

La aplicación se organiza en cuatro zonas funcionales:

1. **Navegación principal:** Inicio, Revisión, Ventas, Gastos, Caja, Forecast, Comisiones, Impuestos, Socios, Documentos y Configuración, según permisos.
2. **Barra global:** búsqueda, captura rápida, pendientes de Revisión, identidad de Empresa y sesión/usuario.
3. **Cabecera contextual:** título, contexto, acción principal, acciones secundarias y contexto temporal cuando corresponda.
4. **Contenido:** Resumen, Lista, Detalle, Formulario, Revisión/Conciliación o Configuración.

No existe selector multicompañía en MVP.

### SCR-GLOBAL-002 — Navegación secundaria

Los módulos con varias vistas mantienen navegación interna estable. Ejemplos:

* Ventas: `Resumen | Ventas | CxC | Facturas emitidas | Cobros | Clientes`.
* Gastos: `Resumen | Gastos | CxP | Facturas recibidas | Pagos | Recurrentes | Proveedores`.

### SCR-GLOBAL-003 — Detalle canónico

Cada objeto material posee un único detalle conceptual. Un acceso desde Inicio, Revisión, búsqueda, contraparte, Forecast u otro objeto relacionado abre el mismo detalle. La UI puede conservar la procedencia para ofrecer `Volver a ...`, sin duplicar la identidad del objeto.

### SCR-GLOBAL-004 — Búsqueda global

Debe localizar objetos autorizados por Cliente, Proveedor, Vendedor, Socio, número de Factura, referencia bancaria, descripción, importe, identificador y Documento. Los resultados se agrupan por tipo y abren siempre el detalle canónico. Buscar no concilia ni modifica.

### SCR-GLOBAL-005 — Captura rápida

Para Administrador, el conjunto inicial es:

* Nueva Venta;
* Nuevo Gasto;
* Registrar Cobro;
* Registrar Pago;
* Transferencia;
* Cargar Documento;
* Importar Movimientos;
* Retiro de Socio;
* Obligación fiscal.

Cada rol recibe solo el subconjunto autorizado. No aparecen globalmente ajustes, reversos, correcciones de Allocation, rectificaciones o notas de crédito.

---

## 4. Inicio

### SCR-HOME-001 — Inicio

Responde:

> ¿Cómo está la empresa hoy?

Inicio es una vista de situación y no una bandeja operativa.

### Contexto temporal

Se distinguen dos semánticas:

* **Posición actual:** Caja, compromisos, Caja libre, CxC y CxP actuales.
* **Actividad:** Ventas, Facturación, Cobros, Gastos, Pagos, Comisiones y Retiros dentro de un período.

Selector de actividad recomendado:

* Mes actual;
* Mes anterior;
* Últimos 30 días;
* Año actual;
* Personalizado.

Cambiar el período de actividad no altera silenciosamente Caja actual, Caja comprometida, Caja libre ni el inicio del Forecast.

### Caja

Debe mostrar:

* Caja actual;
* Caja comprometida;
* Caja libre confirmada;
* Caja libre estimada · 30 días;
* posición resumida por Cuenta;
* diferencias de conciliación.

### D-UI-009 — Saldo observado no sustituye al calculado

Cuando exista diferencia se muestran `calculado`, `observado` y `diferencia` por separado.

### Forecast

Debe mostrar:

* Caja inicial;
* proyectada 30/60/90 días;
* entradas esperadas;
* salidas esperadas;
* primera fecha negativa, si existe;
* elementos relevantes fuera de curva.

### Ventas

Debe mostrar:

* vendido neto;
* facturado neto;
* pendiente de facturar neto;
* CxC actual;
* CxC vencida;
* Cobros efectivos del período.

### Gastos

Debe mostrar:

* Gasto económico;
* CxP;
* vencido;
* próximos Pagos;
* categorías principales.

### Obligaciones específicas

Se muestran separadamente:

* Comisiones: generadas, pendientes, pagadas;
* Impuestos: estimados, confirmados, próximo vencimiento;
* Socios: Retiros del período.

### Calidad operativa

Solo resumen/conteos:

* pendientes críticos;
* Cuentas con diferencia;
* Movimientos sin clasificar;
* Conciliaciones propuestas;
* Propuestas IA pendientes.

### D-UI-010 — Todo KPI material tiene drill-down

Cada indicador abre el módulo propietario con filtros equivalentes.

---

## 5. Revisión

### SCR-REV-001 — Revisión

Responde:

> ¿Qué necesita intervención humana?

Existe una única cola transversal, no una cola distinta por módulo.

Cabecera:

* total pendiente;
* críticos;
* alta prioridad;
* antigüedad del más antiguo.

No se suman importes heterogéneos como si fueran una posición financiera.

Vistas mínimas:

`Todos | Críticos | Dinero y cuentas | Conciliación | Documentos e IA | Planificación`

Filtros:

* prioridad;
* antigüedad;
* Cuenta;
* contraparte;
* tipo;
* origen;
* módulo.

Orden inicial:

1. Crítica;
2. Alta;
3. Normal;
4. dentro de cada prioridad, más antiguo primero.

### SCR-REV-002 — Elemento de Revisión

Debe mostrar:

* prioridad;
* problema concreto;
* objeto principal;
* contraparte/Cuenta;
* importe relevante;
* antigüedad;
* motivo;
* origen;
* estados actuales;
* propuesta, si existe;
* acción recomendada.

`Requiere revisión` siempre explica por qué.

### D-UI-011 — La resolución es derivada

No existe `Marcar como resuelto`. El elemento desaparece cuando se resuelve la condición real: Movimiento clasificado, Cobro imputado, saldo a favor confirmado, Factura conciliada, fecha esperada definida, Documento revisado, etc.

### D-UI-012 — No existe confirmación material ciega

Antes de una conciliación o Allocation material se muestran objetos, importes, evidencia, diferencias, resultado y efecto financiero. Si el dinero ya existe debe mostrarse `Caja no cambiará porque el Movimiento ya está registrado`.

### D-UI-013 — Sin confirmación financiera masiva en MVP

No existen `Confirmar todas`, `Aceptar todas`, asignaciones masivas de Cobros/Pagos ni confirmación masiva de propuestas financieras.

### SCR-REV-003 — Contexto de resolución

Debe organizar la información en:

* Qué sabemos;
* Qué falta;
* Qué propone el sistema;
* Evidencia;
* Impacto de confirmar.

### SCR-REV-004 — Estado vacío

Texto funcional:

`No hay elementos que requieran revisión.`

Puede informar última importación o corte de conciliación, pero no afirmar que toda la empresa está libre de problemas.

---

## 6. Ventas

## 1. Alcance del bloque

Este bloque especifica las siguientes vistas web:

* Resumen de Ventas;
* lista de Ventas;
* Nueva Venta;
* detalle de Venta;
* Cuentas por cobrar;
* Facturas emitidas;
* detalle de Factura emitida;
* Cobros;
* Registrar Cobro;
* detalle de Cobro;
* Clientes;
* detalle de Cliente.

No redefine reglas financieras. Las pantallas deben reflejar las reglas establecidas en CPY-BASE-01 a CPY-BASE-08.

---

# 2. Principios específicos del ciclo de ingresos

## D-UI-014 — Venta, Factura y Cobro conservan identidad visual propia

La interfaz nunca debe presentar estos conceptos como etapas intercambiables de un único registro.

Una Venta puede existir:

* sin Factura;
* con Factura parcial;
* sin Cobro;
* con Cobro parcial;
* completamente cobrada.

Registrar una Factura no crea otra Venta ni modifica Caja.

Registrar un Cobro sí modifica Caja y reduce CxC únicamente por la porción imputada.

---

## D-UI-015 — La posición por cobrar se explica desde la Venta

La CxC es una vista derivada.

No tendrá:

* botón “Nueva cuenta por cobrar”;
* edición manual de saldo;
* botón “Marcar cobrada”;
* estado manual independiente.

Toda modificación del saldo debe provenir de:

* Cobro;
* aplicación de anticipo;
* corrección de Allocation;
* Ajuste económico;
* incobrable;
* quita u otra excepción formal.

---

## D-UI-016 — Facturación y Cobro se muestran como dimensiones separadas

Ejemplo válido:

**Venta $330.000 netos**

* Facturada: 50%
* Cobro: 75%
* Vencida: sí

La interfaz no debe inferir:

`facturada = cobrada`

ni:

`no facturada = no exigible`.

---

## D-UI-017 — Los importes deben indicar su semántica

Cuando pueda existir ambigüedad debe indicarse:

* Neto;
* IVA;
* Total;
* Saldo.

Ejemplo:

`Vendido neto: $330.000`

`Total a cobrar: $399.300`

No debe mostrarse simplemente `$330.000` si el usuario puede interpretarlo como total monetario.

---

# 3. SCR-SAL-001 — Resumen de Ventas

## Objetivo

Responder:

> ¿Cómo está funcionando el ciclo comercial del período?

El Resumen de Ventas profundiza en la sección de Ventas de Inicio.

## Contexto temporal

Selector propio del módulo.

Valor inicial:

`Mes actual`

Opciones mínimas:

* Mes actual;
* Mes anterior;
* Últimos 30 días;
* Año actual;
* Personalizado.

La semántica temporal debe estar indicada en cada KPI.

## KPIs principales

### Vendido neto

Ventas por fecha económica.

### Facturado neto

Facturas emitidas por fecha de emisión.

### Pendiente de facturar neto

Saldo actual de Ventas confirmadas todavía no documentado por Facturas asignadas.

### Cobros efectivos

Cobros reales cuya fecha monetaria cae dentro del período.

### CxC actual

Saldo monetario todavía exigible a clientes.

### CxC vencida

Porción de CxC cuyo vencimiento ya pasó.

### Ventas pendientes de Cobro

Cantidad de Ventas con saldo.

### Ventas pendientes de Factura

Cantidad de Ventas con neto no facturado.

---

## Desgloses recomendados

Sin definir todavía la representación gráfica concreta, la pantalla debe poder mostrar:

### Por vendedor

* vendido neto;
* cobrado;
* CxC;
* Comisión generada.

### Por cliente

* vendido;
* CxC;
* vencido.

### Evolución temporal

* vendido;
* facturado;
* cobrado.

### Calidad operativa

* Ventas con diferencia de facturación;
* CxC vencida;
* CxC vencida sin fecha esperada;
* Facturas emitidas sin asignar;
* Cobros sin imputar pendientes.

---

## D-UI-018 — Los KPIs del resumen no crean una segunda definición financiera

Todos los indicadores deben derivarse de las mismas reglas utilizadas en listas y detalles.

Click sobre un KPI abre su vista propietaria con filtros equivalentes.

Ejemplo:

`CxC vencida → Cuentas por cobrar · estado vencida`

---

# 4. SCR-SAL-002 — Lista de Ventas

## Objetivo

Ser el catálogo operativo de hechos comerciales.

## Columnas mínimas

* identificación de Venta;
* fecha económica;
* Cliente;
* descripción resumida;
* Vendedor;
* Neto;
* Total;
* facturación;
* Cobro;
* saldo CxC;
* vencimiento;
* fecha esperada de Cobro;
* alertas/revisión.

No todas las columnas deben mostrarse simultáneamente en pantallas pequeñas; CPY-BASE-09 define la información necesaria, no todavía el layout responsive.

---

## Estado de facturación

Mostrar separadamente:

* No facturada;
* Parcialmente facturada;
* Facturada.

Si existe discrepancia:

`Con diferencia`

como señal adicional.

---

## Estado de Cobro

* Pendiente;
* Parcialmente cobrada;
* Cobrada.

## Vencimiento

* Sin vencimiento;
* A vencer;
* Vence hoy;
* Vencida;
* Saldada/no aplica.

---

## Filtros

Deben poder combinarse:

### Período

Por fecha económica.

### Cliente

Uno o varios.

### Vendedor

Uno o varios, según alcance.

### Facturación

* No facturada;
* Parcial;
* Facturada.

### Cobro

* Pendiente;
* Parcial;
* Cobrada.

### Vencimiento

* Vencida;
* Vence hoy;
* A vencer;
* Sin vencimiento.

### Revisión

* Con diferencia;
* Requiere revisión;
* Sin incidencias.

### Vida/corrección

* Vigentes;
* Revertidas/canceladas;
* Todas.

---

## Orden por defecto

`Fecha económica descendente`

Las vistas derivadas como CxC utilizarán otros órdenes más apropiados.

---

## Acciones desde la lista

### Permitidas

* Nueva Venta;
* abrir Venta;
* filtrar;
* buscar;
* exportación futura si se incorpora.

### No permitidas directamente desde fila

* marcar cobrada;
* marcar facturada;
* cancelar;
* modificar importe;
* registrar ajuste;
* corregir Allocation.

Las acciones materiales ocurren desde contexto.

---

# 5. SCR-SAL-003 — Nueva Venta

## Objetivo

Registrar manualmente por web un hecho comercial.

## Campos mínimos

### Cliente

Obligatorio.

Debe permitir:

* buscar Cliente existente;
* seleccionar;
* crear Cliente básico cuando el usuario autorizado determine que no existe.

La creación rápida de Cliente no convierte esta pantalla en un CRM.

### Vendedor

Obligatorio conforme al modelo actual.

La selección está limitada por permisos.

Al confirmar la Venta se congela el porcentaje de Comisión aplicable.

### Fecha económica

Obligatoria.

Valor inicial razonable:

`hoy`

pero editable antes de confirmar.

### Descripción

Obligatoria.

Debe admitir texto comercial libre suficiente para explicar la operación.

### Importe

La pantalla debe soportar la entrada principal definida por las reglas del dominio.

Caso común:

* Neto;
* tasa IVA.

El sistema calcula:

* IVA;
* Total.

Debe mostrar el cálculo antes de confirmar.

### Condición de Cobro

Debe permitir como mínimo:

* fecha de vencimiento explícita;
* plazo en días.

Si se informa plazo:

`Vencimiento = fecha económica + N días calendario`

### Fecha esperada de Cobro

Opcional.

Es planificación.

No reemplaza el vencimiento contractual.

---

## Resumen previo a confirmar

Antes de crear la Venta debe mostrarse:

**Cliente**

Juan Pérez

**Vendedor**

Carlos

**Venta neta**

$330.000

**IVA 21%**

$69.300

**Total a cobrar**

$399.300

**Vencimiento**

30/09/2026

**Comisión aplicable**

10% sobre neto al cobrarse

**Impacto**

* Vendido neto: +$330.000
* CxC: +$399.300
* Caja: sin cambio
* Comisión generada: $0
* Estado inicial: pendiente de facturación y Cobro

---

## UI-ACT-SAL-001 — Confirmar Venta

CTA:

`Confirmar venta`

Al confirmar:

1. validar campos;
2. validar importes;
3. validar permisos;
4. congelar regla de Comisión;
5. crear Venta oficial;
6. recalcular CxC y estados;
7. crear auditoría;
8. abrir detalle de Venta.

---

## D-UI-019 — No existe estado “guardada pero no confirmada” como hecho financiero

Si más adelante queremos guardar formularios inconclusos como borradores, serán borradores de captura.

Nunca deberán confundirse con Ventas oficiales.

---

# 6. SCR-SAL-004 — Detalle de Venta

Es una de las pantallas más importantes del sistema.

## Pregunta principal

> ¿Qué ocurrió con esta Venta desde que se confirmó hasta su situación actual?

---

## Cabecera conceptual

Debe hacer visible:

* Cliente;
* descripción;
* importe neto;
* IVA;
* total;
* fecha económica;
* Vendedor;
* estado de facturación;
* estado de Cobro;
* vencimiento;
* revisión/incidencias.

Acción primaria contextual depende de la situación.

Ejemplos:

* `Cargar factura`
* `Registrar cobro`
* `Aplicar saldo a favor`

No debe existir una acción universal independiente del estado.

---

# 7. Resumen financiero de Venta

Debe mostrar al menos:

### Venta

* Neto original/vigente;
* IVA;
* Total exigible.

### Facturación

* Neto facturado;
* Neto pendiente de facturar;
* porcentaje documentado.

### Cobro

* Total cobrado asignado;
* saldo CxC;
* porcentaje cobrado.

### Comisión

* porcentaje congelado;
* Comisión generada;
* Comisión pendiente;
* Comisión pagada.

---

## D-UI-020 — Una corrección histórica no borra cifras anteriores

Cuando existan ajustes, el detalle debe poder mostrar:

* importe original;
* ajustes;
* importe vigente.

Ejemplo:

`Venta original: $500.000`

`Quita posterior: -$100.000`

`Venta vigente: $400.000`

No se limita a reemplazar el importe por `$400.000`.

---

# 8. Fechas de Venta

Debe exponer claramente:

* fecha económica;
* fecha de vencimiento;
* fecha esperada de Cobro;
* fecha de registro.

Si la fecha esperada difiere del vencimiento, ambas permanecen visibles.

Ejemplo:

`Vencimiento contractual: 31/08`

`Cobro esperado: 15/09`

---

# 9. Sección Facturación dentro de Venta

Debe mostrar todas las Facturas relacionadas.

Por cada Factura:

* número;
* emisión;
* neto;
* importe asignado a esta Venta;
* IVA;
* total;
* estado de asignación;
* diferencias;
* Documento.

Debe existir:

`Ver factura`

que abre el detalle canónico de Invoice.

---

## Acciones

Cuando existe pendiente de facturar:

`Cargar factura`

o:

`Asignar factura existente`

según contexto.

Una Factura existente no se duplica para poder relacionarla.

---

# 10. Sección Cobros dentro de Venta

Debe mostrar:

* Cobros asignados;
* fecha monetaria;
* importe total del Cobro;
* importe aplicado a esta Venta;
* Cuenta financiera;
* estado de imputación del Cobro;
* Comisión generada por esa aplicación.

Debe distinguir cuando un Cobro fue mayor y parte se aplicó a otras Ventas.

---

## Acciones

Si existe saldo CxC:

* `Registrar cobro`;
* `Aplicar saldo a favor`, cuando corresponda.

Si saldo = 0:

no debe aparecer `Registrar cobro` como acción ordinaria sobre la Venta.

Una nueva entrada adicional deberá tratarse como saldo a favor, corrección u otro caso compatible.

---

# 11. Sección Comisión dentro de Venta

Debe mostrar:

* Vendedor;
* porcentaje congelado;
* Comisión máxima sobre la Venta vigente;
* generado hasta ahora;
* pendiente de pago;
* pagado;
* ajustes.

Desde cada generación se podrá navegar al Cobro que la originó.

---

# 12. Documentos y evidencia

Debe mostrar evidencia relacionada:

* mensaje original;
* Facturas;
* comprobantes;
* otros Documentos.

Acciones:

* cargar Documento;
* abrir Documento;
* revisar relación.

Documento no reemplaza la operación.

---

# 13. Historial

Debe mostrar cronológicamente:

* confirmación de Venta;
* cambios auditados;
* Facturas asignadas;
* Cobros aplicados;
* cambios de fecha esperada;
* conciliaciones;
* correcciones de Allocation;
* ajustes;
* reversos;
* cambios derivados relevantes explicables.

Los estados temporales automáticos como “pasó a vencida porque llegó la fecha” no deben fingirse como una edición humana.

---

# 14. Menú de acciones materiales de Venta

Según dependencias y permisos puede incluir:

* editar datos no materiales;
* corregir datos materiales;
* cancelar/revertir Venta;
* registrar ajuste económico;
* registrar incobrable;
* registrar quita/descuento;
* cambiar fecha esperada;
* añadir evidencia.

La disponibilidad depende de las reglas de CPY-BASE-06.

## D-UI-021 — La UI debe seleccionar el mecanismo de corrección correcto

No ofrecer siempre un genérico:

`Editar venta`

Si existen Facturas, Cobros o Comisiones, la interfaz debe conducir al flujo de corrección apropiado.

---

# 15. SCR-REC-001 — Cuentas por cobrar

## Objetivo

Responder:

> ¿Quién nos debe dinero, cuánto, desde cuándo y cuándo esperamos cobrarlo?

Es una vista derivada orientada a cobranza.

---

## Métricas de cabecera

* CxC total;
* vencida;
* vence próximos 7 días;
* sin fecha esperada;
* saldo a favor de clientes, mostrado separadamente.

Los saldos a favor nunca se netean silenciosamente contra CxC global de clientes distintos.

---

## Filas

La unidad principal será la Venta con saldo pendiente.

Mostrar:

* Cliente;
* Venta;
* concepto;
* total exigible vigente;
* Cobros aplicados;
* saldo;
* vencimiento;
* días vencidos;
* fecha esperada;
* estado;
* Facturas relacionadas;
* Vendedor.

---

## D-UI-022 — CxC vencida ordena por urgencia

Orden inicial:

1. vencidas;
2. vence hoy;
3. próximas;
4. sin vencimiento/fecha según contexto.

Dentro de vencidas:

`más días vencida primero`

La interfaz permitirá cambiar el orden.

---

## Acciones rápidas contextuales

Desde una CxC:

* Registrar Cobro;
* actualizar fecha esperada;
* abrir Venta;
* aplicar saldo a favor;
* iniciar ajuste/incobrable desde detalle.

No se permite editar directamente el saldo.

---

## CxC vencida sin nueva fecha

Debe resaltarse porque además queda fuera de la curva base de Forecast.

Acción recomendada:

`Definir fecha esperada`

Esto actualiza planificación, no el vencimiento contractual.

---

# 16. SCR-INV-SAL-001 — Facturas emitidas

## Objetivo

Gestionar y consultar documentación fiscal/comercial de las Ventas sin confundirla con el hecho económico.

---

## Lista

Debe mostrar:

* número;
* fecha de emisión;
* Cliente;
* Neto;
* IVA;
* Total;
* asignado;
* sin asignar;
* estado de asignación;
* diferencia;
* estado del Documento;
* efecto fiscal.

---

## Filtros

* período de emisión;
* Cliente;
* asignación;
* diferencias;
* Documento;
* IVA;
* reemplazada/correctiva;
* revisión.

---

## Acciones

* Cargar Factura;
* abrir;
* asignar a Venta;
* revisar diferencia;
* cargar Documento relacionado.

No:

* registrar Cobro desde la Factura como si la Factura fuera la fuente económica exclusiva.

Puede facilitarse el flujo hacia las Ventas relacionadas, pero la liquidación debe respetar la CxC real.

---

# 17. SCR-INV-SAL-002 — Detalle de Factura emitida

Debe mostrar:

### Datos fiscales/comerciales

* número;
* fecha emisión;
* Cliente;
* Neto;
* IVA;
* Total.

### Artefacto

* Documento original;
* estado de procesamiento;
* fuente;
* extracción IA, cuando corresponda.

### Asignaciones

Por cada Venta:

* Venta;
* importe neto asignado;
* porcentaje/cobertura;
* diferencias.

### Saldo documental

* neto asignado;
* neto sin asignar.

### Efecto fiscal

Debe mostrar que la Factura participa del estimador correspondiente, sin presentarlo como obligación fiscal definitiva.

### Correctivos

* nota de crédito;
* reemplazo;
* invalidación.

### Historial

* extracción;
* confirmación;
* Conciliación;
* correcciones;
* documento correctivo.

---

## D-UI-023 — Factura sin Venta no fuerza creación automática

Si una Factura no tiene operación compatible:

estado:

`Sin asignar · requiere revisión`

Acciones:

* buscar Venta;
* elegir Venta;
* crear propuesta de Venta a partir de la información disponible;
* dejar pendiente.

Crear la Venta requiere confirmación separada.

---

# 18. SCR-COL-001 — Cobros

## Objetivo

Ser el catálogo de liquidaciones monetarias entrantes.

No es el libro completo de movimientos: ese pertenece a Caja.

---

## Métricas

* Cobros del período;
* imputados;
* parcialmente imputados;
* sin imputar pendientes;
* saldos a favor confirmados.

---

## Lista

Mostrar:

* fecha efectiva;
* Cliente cuando esté identificado;
* importe;
* Cuenta;
* imputado;
* no imputado;
* estado de identificación;
* estado de imputación;
* referencia;
* estado de conciliación monetaria;
* incidencia.

---

## Filtros

* fecha de Cobro;
* Cliente;
* Cuenta;
* identificado/no identificado;
* imputado/parcial/sin imputar;
* saldo a favor confirmado;
* conciliación;
* revisión;
* origen manual/importado.

---

# 19. SCR-COL-002 — Registrar Cobro

Puede iniciarse desde:

* acción rápida;
* Venta;
* Cliente;
* CxC.

El contexto modifica el precargado, no las reglas.

---

## Escenario A — Desde Venta

Precargado:

* Cliente;
* Venta;
* saldo pendiente.

Campos:

* importe;
* fecha efectiva;
* Cuenta;
* referencia/evidencia;
* importe a aplicar.

Por defecto puede proponerse:

`min(importe Cobro, saldo Venta)`

pero la asignación debe quedar visible.

---

## Escenario B — Desde Cliente

El usuario introduce:

* importe;
* Cuenta;
* fecha.

Luego distribuye entre Ventas pendientes del Cliente.

El sistema puede proponer asignación, pero el usuario confirma.

---

## Escenario C — Acción rápida sin Venta conocida

Puede registrarse dinero confirmado aun sin conocer la Venta.

Debe permitir:

* Cliente conocido;
* Cliente desconocido;
* importe;
* fecha;
* Cuenta;
* evidencia.

El Cobro puede quedar:

* sin identificar;
* identificado;
* sin imputar.

No se inventa una Venta.

---

# 20. Vista previa del impacto de Cobro

Antes de confirmar debe mostrar:

**Dinero**

`+$399.300 → Banco A`

**Aplicación**

`Venta V-124: $300.000`

`Sin imputar: $99.300`

**CxC**

`Venta V-124: $300.000 → $0`

**Comisión**

`Se generarán $24.793`

cuando corresponda según las reglas deterministas.

Si el Movimiento ya existe porque fue importado del banco:

**Caja**

`Sin nuevo efecto de caja`

`Se utilizará el movimiento bancario existente`

Esta distinción es obligatoria para evitar doble contabilización.

---

## UI-ACT-COL-001 — Confirmar Cobro nuevo

Al confirmar un Cobro que representa dinero todavía no registrado:

* crea Cobro;
* crea Movimiento entrante;
* crea Allocations;
* recalcula CxC;
* genera Comisión correspondiente.

## UI-ACT-COL-002 — Clasificar Movimiento existente como Cobro

Cuando el dinero ya existe:

* reutiliza Movimiento;
* crea/formaliza Cobro;
* crea Allocations;
* recalcula CxC;
* genera Comisión;
* no vuelve a modificar Caja.

---

# 21. Asignación de Cobro a múltiples Ventas

Debe existir una experiencia específica cuando un Cobro cubre varias Ventas.

Mostrar:

**Cobro disponible**

$1.000.000

Tabla/lista de Ventas pendientes:

* Venta;
* fecha;
* vencimiento;
* saldo;
* importe a aplicar.

Resumen dinámico:

`Aplicado: $800.000`

`Sin aplicar: $200.000`

El sistema puede sugerir distribución, pero no debe ocultar las cantidades resultantes.

---

## D-UI-024 — Nunca existe Allocation implícita en UX

Aunque el sistema sugiera:

`Aplicar $300.000 a Venta A`

la confirmación debe mostrar ese importe.

Una simple relación:

`Cobro relacionado con Venta A`

no es suficiente cuando existen parciales.

---

# 22. Saldo a favor de Cliente

Si queda importe sin imputar, la pantalla debe ofrecer explícitamente:

### Mantener pendiente de imputación

Existe trabajo por resolver.

### Confirmar como saldo a favor

Es una situación legítima conocida.

La segunda opción elimina el pendiente operativo, pero conserva técnicamente el dinero sin Allocation a una Venta.

Esto implementa la distinción ya definida en Caja/Conciliación.

---

# 23. SCR-COL-003 — Detalle de Cobro

Debe responder:

> ¿Qué dinero entró, dónde está y qué obligaciones canceló?

---

## Resumen

* importe;
* fecha efectiva;
* Cliente;
* Cuenta;
* referencia;
* origen;
* estado de identificación;
* estado de imputación;
* conciliación.

---

## Movimiento

Mostrar directamente:

* Movimiento de Caja asociado;
* Cuenta;
* importe;
* fecha;
* fuente bancaria/manual;
* conciliación.

CTA:

`Ver movimiento`

---

## Aplicaciones

Por cada Venta:

* Venta;
* saldo previo;
* aplicado;
* saldo posterior;
* Comisión generada.

Resumen:

* total Cobro;
* total imputado;
* no imputado.

---

## Comisión

Mostrar los incrementos generados por las Allocations de este Cobro.

---

## Evidencia

* comprobante;
* movimiento bancario;
* mensaje;
* Documento relacionado.

---

## Correcciones/excepciones

Según contexto:

* corregir Allocation;
* clasificar saldo a favor;
* registrar Refund;
* registrar Reversión monetaria;
* marcar representación duplicada;
* abrir Conciliación.

Una reversión no elimina el Cobro original. El sistema conserva movimiento original, movimiento compensatorio y reapertura de CxC cuando corresponda. Esto es coherente con CPY-BASE-06.

---

# 24. SCR-CUST-001 — Clientes

## Objetivo

Ser una ficha financiera operativa de contraparte, no un CRM.

## Lista

Mostrar:

* Cliente;
* CxC;
* vencido;
* vendido período;
* Cobros período;
* saldo a favor;
* última Venta;
* alertas.

---

## Filtros

* con CxC;
* con vencido;
* con saldo a favor;
* con actividad en período.

No hace falta segmentación comercial avanzada en MVP.

---

# 25. SCR-CUST-002 — Detalle de Cliente

## Cabecera

* nombre/razón social;
* identificación fiscal cuando exista;
* datos mínimos de contacto necesarios;
* CxC;
* vencida;
* saldo a favor.

---

## Secciones

### Ventas

Todas las Ventas del Cliente.

### Cuentas por cobrar

Saldos abiertos y vencidos.

### Facturas

Facturas emitidas.

### Cobros

Cobros asociados.

### Saldo a favor

Cobros confirmados todavía no consumidos.

### Documentos

Evidencia relacionada.

### Historial operativo

Actividad financiera relevante.

---

## Acciones

* Nueva Venta;
* Registrar Cobro;
* aplicar saldo a favor;
* cargar Documento;
* editar datos básicos del Cliente.

No se incluyen funcionalidades CRM como:

* pipeline;
* oportunidades;
* campañas;
* tareas comerciales;
* lead scoring.

---

# 26. D-UI-025 — Crear Cliente desde un flujo no debe interrumpir la operación

Cuando Nueva Venta necesita un Cliente inexistente, debe poder crearse el mínimo registro necesario y continuar con la Venta.

Campos básicos mínimos:

* nombre/razón social;
* identificación fiscal si corresponde;
* datos de contacto mínimos opcionales según operación.

La definición final de campos obligatorios regulatorios dependerá de configuración fiscal posterior, no de esta pantalla.

---

# 27. Correcciones y excepciones dentro del ciclo de Ventas

Las pantallas deben hacer accesibles los siguientes flujos sin convertirlos en módulos separados:

### Venta registrada por error

Desde detalle de Venta.

### Venta reducida/cancelada

Desde detalle, mostrando dependencias.

### Nota de crédito

Desde Factura/Venta correspondiente.

### Incobrable

Desde CxC/Venta.

### Quita o descuento posterior

Desde Venta.

### Refund

Desde Cobro/saldo a favor/Venta según motivo.

### Chargeback

Desde Cobro/Movimiento.

### Cobro duplicado

Desde Cobro/Revisión/Movimiento.

### Allocation incorrecta

Desde Cobro, Venta o Revisión.

---

## D-UI-026 — Corrección económica y devolución monetaria son acciones diferentes

Ejemplo:

Cancelar $100.000 de una Venta ya cobrada puede producir:

1. Ajuste económico de -$100.000 sobre el derecho;
2. saldo a favor del Cliente por $100.000;
3. posteriormente Refund por $100.000.

La UI no debe fusionar estos tres hechos como “anular cobro”.

---

# 28. D-UI-027 — Factura correctiva y Refund tampoco se fusionan

Registrar Nota de crédito:

`Caja: sin cambio`

Registrar Refund:

`Caja: disminuye`

Cuando ambos formen parte del mismo caso, la UI debe mostrar la secuencia y vínculos, no ocultar la diferencia.

---

# 29. Estados vacíos relevantes

## Ventas sin registros

`Todavía no hay ventas confirmadas.`

CTA autorizado:

`Nueva venta`

## CxC vacía

`No hay saldos pendientes de cobro.`

No significa necesariamente que no existan Ventas.

## Facturas emitidas vacías

`No hay facturas emitidas registradas.`

Puede coexistir con Ventas pendientes de facturación.

## Cobros vacíos

`No hay cobros registrados en este contexto.`

## Clientes vacíos

`Todavía no hay clientes registrados.`

---

# 30. Estados sin resultados

Cuando existen datos pero los filtros no devuelven elementos:

`No hay ventas que coincidan con estos filtros.`

Acción:

`Limpiar filtros`

Debe distinguirse de un sistema sin datos.

---

# 31. Estados de procesamiento

## Factura

Puede mostrar:

* Recibida;
* Procesando;
* Procesada;
* Error.

La Venta relacionada no debe quedar bloqueada por completo porque OCR haya fallado.

Debe poder completarse manualmente.

## Conciliación

Puede mostrar propuesta mientras la Venta/Factura permanecen como hechos separados.

## Cobro

Si una confirmación financiera está siendo procesada, las acciones incompatibles quedan temporalmente bloqueadas para evitar repetición accidental.

---

# 32. D-UI-028 — Idempotencia también debe reflejarse en UX

Ante doble click, refresh o reintento:

* no crear otra Venta;
* no crear otro Cobro;
* no crear otra Factura.

Si el backend confirma que la operación ya fue procesada, la UI debe recuperar y mostrar el hecho existente.

No debe decir simplemente “error” provocando que el usuario intente crear otro registro.

---

# 33. Comportamiento por rol en Ventas

## Administrador

Acceso completo al ciclo.

Puede, sujeto a las reglas de corrección:

* crear;
* cobrar;
* conciliar;
* revisar;
* corregir;
* acceder a Comisiones;
* ver información financiera completa.

## Operador administrativo

Puede:

* crear Venta cuando esté autorizado;
* registrar/cargar Factura;
* registrar Cobro;
* imputar;
* conciliar;
* gestionar Clientes;
* aportar evidencia.

Las correcciones materiales dependerán de la futura matriz final de permisos.

## Vendedor

Acceso exclusivamente a su ámbito:

* Mis Ventas;
* detalle de sus Ventas;
* sus Cobros;
* sus Comisiones;
* documentos relacionados;
* Nueva Venta.

No ve:

* Ventas de otros;
* Caja global;
* CxC global;
* Cobros globales;
* Comisiones de otros vendedores.

## Socio

Lectura financiera conforme a permisos.

Puede consultar Ventas, CxC y Cobros, pero no necesariamente ejecutar acciones operativas.

---

# 34. D-UI-029 — El Vendedor ve la realidad de sus Ventas, no la Caja de la empresa

En un Cobro relacionado con su Venta puede ver:

* importe Cobrado;
* fecha;
* Venta afectada;
* Comisión generada.

No necesita ver:

* saldo total de la Cuenta bancaria;
* otros Movimientos;
* conciliación bancaria global.

---

# 35. Navegación relacional mínima del ciclo

Debe ser posible recorrer:

`Cliente → Venta → Factura`

`Cliente → Venta → Cobro`

`Venta → Cobro → Movimiento → Cuenta`

`Venta → Cobro → Comisión`

`Factura → Documento`

`Cobro → Evidencia`

`Cobro → Conciliación`

`CxC → Venta`

sin volver a buscar manualmente cada objeto.

---

# 36. Resultado del bloque

Con este bloque quedan definidas funcionalmente las pantallas web correspondientes al ciclo completo de ingresos:

1. Resumen de Ventas;
2. Lista de Ventas;
3. Nueva Venta;
4. Detalle de Venta;
5. Cuentas por cobrar;
6. Facturas emitidas;
7. Detalle de Factura;
8. Cobros;
9. Registrar Cobro;
10. Detalle de Cobro;
11. Clientes;
12. Detalle de Cliente.

También quedan cerrados:

* estados y filtros relevantes;
* impacto previo a confirmaciones;
* interacción con parciales;
* saldos a favor;
* navegación relacional;
* comportamiento según rol;
* acceso contextual a excepciones;
* distinción visual Venta / Factura / Cobro / Movimiento;
* principio de no edición directa de CxC.

---

## 7. Gastos

### 7.1 Alcance

Este bloque cubre Resumen de Gastos, lista de Gastos, Nuevo Gasto, detalle de Gasto, CxP, Facturas recibidas, Pagos, Recurrentes, Ocurrencias y Proveedores.

### D-UI-030 — Gasto, Factura recibida y Pago conservan identidad propia

La UI refleja `Gasto/obligación → Factura/comprobante → Pago → Movimiento`. Confirmar Gasto reconoce obligación y CxP, pero no reduce Caja. La Factura documenta y puede afectar el estimador fiscal, sin duplicar Gasto ni Caja. El Pago sí representa salida monetaria real.

### D-UI-031 — CxP es derivada

No existen `Nueva cuenta por pagar`, edición manual de saldo ni `Marcar como pagado`. El saldo surge de la obligación vigente, Pagos asignados y ajustes formales.

### D-UI-032 — Documentación, Pago y vencimiento son dimensiones independientes

Un Gasto puede estar `Documentado + Parcialmente pagado + Vencido` simultáneamente. Sin Factura no significa obligación inexistente.

### D-UI-033 — Importe económico y obligación monetaria se distinguen

Cuando exista IVA conocido se muestran Neto, IVA y Total. CxP/Pagos trabajan sobre el total monetario; la UI no inventa descomposición fiscal cuando no existe evidencia suficiente.

### SCR-EXP-001 — Resumen de Gastos

Responde: **¿Qué obligaciones económicas tiene la empresa, cuánto falta pagar y qué egresos se aproximan?**

Selector: Mes actual, Mes anterior, Últimos 30 días, Año actual y Personalizado.

KPIs:

* Gasto económico del período, por fecha económica;
* CxP actual;
* CxP vencida;
* Pagos efectivos del período, por fecha monetaria;
* próximos Pagos;
* Gastos sin documentar;
* Recurrentes previstos, explícitamente estimados.

Desgloses por categoría, Proveedor, evolución y calidad operativa.

### D-UI-034 — Gasto del período y Pago del período no se mezclan

Un Gasto de agosto pagado en septiembre pertenece al Gasto económico de agosto y al Pago monetario de septiembre.

### SCR-EXP-002 — Lista de Gastos

Columnas mínimas:

* ID;
* fecha económica;
* Proveedor;
* descripción;
* categoría;
* Neto/IVA/Total cuando estén disponibles;
* estado documental;
* estado de Pago;
* saldo CxP;
* vencimiento;
* fecha esperada de Pago;
* origen recurrente;
* incidencias.

Filtros combinables por período, Proveedor, categoría, documentación, Pago, vencimiento, recurrente, revisión y vida/corrección. Orden por defecto: fecha económica descendente.

No se permite desde la fila marcar Pagado, alterar saldo, cancelar ni corregir Allocations.

### SCR-EXP-003 — Nuevo Gasto

Campos mínimos:

* Proveedor cuando corresponda, con creación básica inline;
* categoría;
* descripción;
* fecha económica;
* Total conocido o Neto + IVA;
* vencimiento/plazo;
* fecha esperada de Pago;
* Documento opcional.

La vista previa debe mostrar el impacto sobre Gasto, CxP, Caja comprometida y Forecast, indicando `Caja: sin cambio`.

### UI-ACT-EXP-001 — Confirmar Gasto

Valida, crea Gasto oficial, recalcula CxP, compromiso/Forecast y auditoría, y abre el detalle.

### D-UI-035 — Una previsión no se convierte en Gasto para verla en CxP

Una ocurrencia recurrente prevista sigue siendo estimación hasta materializarse.

### SCR-EXP-004 — Detalle de Gasto

Debe responder: **¿Qué obligación existe, qué la respalda, cuánto queda pagar y qué dinero salió por ella?**

Cabecera:

* Proveedor;
* descripción/categoría;
* Neto/IVA/Total;
* fecha económica;
* estados documental, Pago y vencimiento;
* fecha esperada;
* incidencias.

Resumen financiero:

* importe original;
* ajustes;
* importe vigente;
* documentado/sin documentar;
* pagado asignado;
* saldo CxP;
* participación en Forecast.

### D-UI-036 — Ajustes históricos visibles

Una reducción posterior no borra Gasto ni Pagos previos. Un exceso ya pagado puede originar saldo a favor frente al Proveedor.

Secciones: Facturas, Pagos, origen recurrente, evidencia, conciliaciones, historial y acciones materiales contextuales.

### D-UI-037 — Editar Gasto no elude correcciones

Con Facturas/Pagos relacionados, cualquier cambio material debe usar un flujo específico con consecuencias explícitas.

### SCR-PAYABLE-001 — Cuentas por pagar

Responde: **¿Qué debemos, a quién, cuánto y cuándo tendremos que pagarlo?**

Métricas: CxP total, vencida, próximos 7 días, sin fecha esperada y anticipos/saldos a favor de Proveedores separados.

Unidad principal: Gasto con saldo. Muestra Proveedor, Gasto, categoría, vigente, Pagos, saldo, vencimiento, días vencidos, fecha esperada, documentación e incidencia.

Orden: vencidas → vence hoy → próximas → sin fecha; dentro de vencidas, mayor antigüedad primero.

Acciones: Registrar Pago, modificar fecha esperada, abrir Gasto, aplicar anticipo.

### D-UI-038 — Obligación vencida y CxC vencida tienen semántica de Forecast distinta

Una obligación vencida es exigible inmediatamente; una CxC vencida sin nueva fecha no se proyecta automáticamente hoy.

### SCR-INV-EXP-001 — Facturas recibidas

Lista: número, emisión, Proveedor, Neto, IVA, Total, IVA computable, asignado/no asignado, estado, diferencias, Documento e incidencia.

Filtros por emisión, Proveedor, asignación, diferencia, IVA computable, procesamiento, correctiva/reemplazada y revisión.

### D-UI-039 — Factura recibida sin Gasto no crea obligación silenciosamente

Puede quedar `Registrada · Sin asignar`; la UI puede proponer crear Gasto, pero requiere confirmación separada.

### SCR-INV-EXP-002 — Detalle de Factura recibida

Incluye datos estructurados, Documento, tratamiento fiscal, asignaciones a Gastos, saldo documental, correctivos e historial.

### D-UI-040 — Error OCR y error real de Factura son distintos

Corregir extracción no genera nota de crédito ni ajuste económico.

### SCR-PAY-001 — Pagos

Catálogo canónico de liquidaciones monetarias salientes. Muestra fecha, contraparte, importe, Cuenta, imputado/no imputado, tipos de obligación, referencia, conciliación e incidencia.

### D-UI-041 — Un Payment es canónico aunque cancele diferentes tipos de obligación

Puede aplicarse a Gastos, Comisiones y Obligaciones fiscales mediante Allocations sin duplicarse.

### SCR-PAY-002 — Registrar Pago

Puede iniciarse desde Gasto, Proveedor, CxP, Comisión, Obligación fiscal, acción rápida o Movimiento existente.

Escenarios:

* Gasto conocido: precarga contraparte, saldo y destino;
* Proveedor: distribución entre obligaciones compatibles;
* obligación desconocida: Pago real sin imputar;
* Movimiento bancario existente: se reutiliza y no se vuelve a reducir Caja.

Vista previa obligatoria de dinero, Allocations, saldos posteriores y saldo sin aplicar.

### UI-ACT-PAY-001 — Confirmar Pago nuevo

Crea Payment, Movimiento saliente, Allocations y recalcula obligaciones.

### UI-ACT-PAY-002 — Clasificar Movimiento existente como Pago

Formaliza/reutiliza Payment, crea relaciones y Allocations, sin nuevo efecto de Caja.

### D-UI-042 — Anticipo a Proveedor no se resta otra vez de Caja comprometida

El dinero ya salió; el anticipo es una posición frente al Proveedor.

### SCR-PAY-003 — Detalle de Pago

Muestra importe, fecha, contraparte, Cuenta, Movimiento, referencia, imputación, Allocations, evidencia, conciliación, reversos y reintegros relacionados.

### D-UI-043 — Pago revertido y SupplierRefund son distintos

Pago revertido: el Pago deja de ser efectivo y reabre obligación. SupplierRefund: el Pago fue válido y luego el Proveedor devuelve dinero.

### SCR-RECUR-001 — Gastos recurrentes

Separa reglas recurrentes y ocurrencias. La regla muestra nombre, Proveedor, categoría, frecuencia, importe esperado, próxima ocurrencia y activa/inactiva.

### SCR-RECUR-002 — Ocurrencias recurrentes

Muestra regla, período, fecha prevista, importe esperado, estado, Gasto materializado y desviación esperado/real.

Estados: Prevista, Requiere revisión, Materializada, Omitida.

### UI-ACT-RECUR-001 — Materializar ocurrencia

Precarga datos esperados; el usuario confirma importe y datos definitivos. Al confirmar se crea Gasto, la ocurrencia pasa a Materializada y Forecast sustituye previsión por realidad.

### UI-ACT-RECUR-002 — Omitir ocurrencia

Solo afecta esa ocurrencia, queda auditado y deja de participar del Forecast.

### D-UI-044 — Llegar la fecha no crea automáticamente un Gasto

`Prevista → Requiere revisión`, nunca `Prevista → Gasto` sin confirmación.

### SCR-SUP-001 — Proveedores

Lista financiera operativa: Proveedor, Gasto del período, CxP, vencido, Pagos, saldo a favor, última operación e incidencias.

### SCR-SUP-002 — Detalle de Proveedor

Incluye identidad, CxP, vencido, saldo a favor, Gastos, Facturas, Pagos, anticipos, reintegros, Documentos y Recurrentes.

### D-UI-045 — Crear Proveedor básico no interrumpe el flujo

Puede crearse el registro mínimo dentro de Nuevo Gasto/Pago y regresar al flujo.

### D-UI-046 — La UI no cierra obligaciones inventando Pagos

Si no hubo dinero, corresponde ajuste económico; si hubo dinero, corresponde Payment.

### D-UI-047 — Reintentar no duplica Gasto, Factura, Pago ni materialización

La UI recupera el hecho existente cuando la operación ya fue aceptada.

### D-UI-048 — Gastos no absorbe otras salidas

Comisiones, impuestos, Retiros, Refunds, Transferencias y CashAdjustments conservan identidad funcional propia.

---

## 8. Caja y Forecast

### D-UI-049 — Caja representa únicamente dinero real

Se construye con saldos iniciales, CashMovements y CashAdjustments confirmados; no suma Ventas, Facturas, CxC, Gastos, CxP ni estimaciones.

### D-UI-050 — Saldo calculado y observado nunca se fusionan

Una Cuenta puede mostrar calculado, observado, fecha de observación y diferencia. El calculado sigue siendo la base oficial explicable hasta resolver diferencias.

### D-UI-051 — Clasificar dinero no vuelve a mover Caja

Un Movimiento real ya afecta Caja. Clasificarlo después solo agrega explicación y efectos no monetarios derivados.

### D-UI-052 — Cuenta activa e incluida en Caja son dimensiones independientes

Inactivar no elimina saldo; excluir de Caja es una acción distinta y material.

### SCR-CASH-001 — Resumen de Caja

Responde: **¿Cuánto dinero real tiene hoy la empresa, dónde está y cuánto está comprometido?**

Métricas:

* Caja actual;
* Caja comprometida confirmada;
* Caja libre confirmada;
* Caja libre estimada · 30 días;
* Reservas estimadas · 30 días.

La composición de compromisos y reservas debe tener drill-down.

### D-UI-053 — Compromisos confirmados y reservas estimadas se separan

No se presentan como una única obligación sin desglose.

Por Cuenta: nombre, tipo, saldo calculado, observado, fecha, diferencia, conciliación e inclusión en Caja.

### D-UI-054 — Diferencia de Cuenta es alerta, no sobrescritura

La acción es `Revisar diferencia`, no `Actualizar saldo`.

### SCR-ACC-001 — Cuentas financieras

Lista: Cuenta, tipo, activa/inactiva, incluida, calculado, observado, fecha observada, diferencia, conciliada hasta e incidencias.

### SCR-ACC-002 — Detalle de Cuenta

Debe responder: **¿Por qué esta Cuenta tiene este saldo?**

Incluye cabecera, composición `saldo inicial + entradas - salidas = saldo calculado`, Movimientos, observaciones externas, conciliación e historial.

### D-UI-055 — Excluir Cuenta con saldo requiere advertencia material

Debe mostrar impacto sobre Caja consolidada, exigir confirmación y motivo.

### SCR-CASHMOV-001 — Movimientos

Libro operativo de dinero real. Columnas: fecha monetaria, Cuenta, dirección, importe, descripción/referencia, contraparte, clasificación, origen, conciliación e incidencia.

Tipos iniciales: Cobro, Pago, Transferencia, Retiro, Refund, SupplierRefund, MonetaryReversal, CashAdjustment, saldo inicial, sin clasificar y otros admitidos.

### D-UI-056 — Movimiento y operación explicativa se muestran por separado

El registro bancario y el Cobro/Pago relacionado no aparentan ser dos movimientos de dinero.

### SCR-CASHMOV-002 — Importar Movimientos

Antes de confirmar se muestran Cuenta, período, cantidad detectada, nuevos, ya importados, potenciales duplicados/conflictos e inválidos.

### UI-ACT-CASH-001 — Confirmar importación

Debe garantizar idempotencia de referencias externas, importar nuevos Movimientos, actualizar Caja, conservar procedencia y enviar pendientes a Revisión.

### D-UI-057 — Movimiento importado confiable afecta Caja antes de clasificarse

La UI puede mostrar cuántos Movimientos nuevos requieren explicación sin demorar el reconocimiento de dinero real.

### SCR-CASHMOV-003 — Detalle de Movimiento

Incluye Cuenta, dirección, importe, fecha, referencia, contraparte, fuente, identificador externo, clasificación, operación explicativa, evidencia, Conciliaciones e historial.

### D-UI-058 — Clasificar muestra el efecto no monetario

Ejemplo Movimiento existente +$500.000 → Cobro de Venta: `Caja sin cambio`, `CxC -$500.000`, Comisión según corresponda.

### SCR-TRF-001 — Transferencias

Lista: fecha, origen, destino, importe, estado, ambos Movimientos, comisión bancaria relacionada y diferencias.

Estados: Completa, Parcial, Con diferencia.

### SCR-TRF-002 — Registrar Transferencia

Campos: origen, destino, importe, fecha, referencia/evidencia. La misma Cuenta no puede ser origen y destino.

Vista previa: salida origen, entrada destino, `Caja consolidada: sin cambio`.

### UI-ACT-TRF-001 — Confirmar Transferencia

Crea AccountTransfer, Movimiento saliente y Movimiento entrante; efecto consolidado cero.

### D-UI-059 — Comisión bancaria no se oculta en Transferencia

Una diferencia plausible por comisión se modela como realidad separada.

### SCR-TRF-003 — Detalle de Transferencia

Muestra origen, destino, importe, fecha, ambos Movimientos, estado, diferencias, comisión, evidencia, Conciliaciones e historial.

### SCR-ACCREC-001 — Conciliación de Cuenta

Contexto obligatorio: Cuenta, fecha de corte, saldo calculado, observado, fuente y diferencia. Revisa Movimientos externos, internos, duplicados, reversos y diferencias.

### D-UI-060 — Igualdad de saldo final no basta

Una Cuenta solo se considera conciliada cuando también existe trazabilidad de Movimientos; duplicados/omisiones compensadas no se aceptan.

Cierre: `Confirmar conciliación hasta [fecha]`, mostrando saldos y cantidad de Movimientos cubiertos.

### SCR-CASHADJ-001 — Ajuste de Caja contextual

Solo desde Cuenta/Conciliación/diferencia. Campos: Cuenta, importe, dirección, fecha, motivo y evidencia.

### D-UI-061 — CashAdjustment requiere privilegio elevado

Se usa solo cuando existe diferencia monetaria real que no puede explicarse mejor por Movimientos faltantes, duplicados o reversos.

### D-UI-062 — Forecast empieza en Caja actual

No comienza sumando CxC como si ya fuera dinero.

### D-UI-063 — Forecast sin probabilidades ponderadas en MVP

Cada evento conserva importe completo y clase de certeza.

### D-UI-064 — Todo evento de Forecast enlaza a su origen

No existe evento editable como fuente independiente.

### SCR-FC-001 — Proyección

Horizontes 30/60/90; default 90 días.

Resumen:

* Caja actual;
* Caja final proyectada;
* entradas;
* salidas confirmadas;
* salidas estimadas;
* salidas condicionales;
* mínimo proyectado y fecha;
* primera fecha negativa;
* elementos fuera de curva.

### D-UI-065 — Proyección negativa no se oculta

Debe indicar desde qué fecha se vuelve negativa y qué eventos la producen.

### D-UI-066 — Certeza no depende solo de color

FC-1 Obligación confirmada, FC-2 Derecho confirmado/Cobro esperado, FC-3 Estimación planificada, FC-4 Condicional.

### SCR-FC-002 — Entradas esperadas

Muestra fecha esperada, tipo, contraparte, fuente, importe, certeza, vencimiento contractual e incidencia. Incluye CxC fechada y reintegros confirmados esperados; excluye Cobros ya reales.

### D-UI-067 — CxC vencida sin nueva fecha sale de la curva

Aparece en `Sin fecha / fuera de curva`, no se desplaza automáticamente a hoy.

### SCR-FC-003 — Salidas esperadas

Fuentes confirmadas: Gastos, Comisiones generadas, Obligaciones fiscales y devoluciones confirmadas. Estimadas: recurrentes e IVA estimado. Condicionales: Comisión potencial asociada a Cobro esperado.

Obligación confirmada vencida: `Exigible ahora`.

### SCR-FC-004 — Sin fecha / fuera de curva

Incluye CxC vencida sin fecha nueva, CxC sin fecha, obligaciones confirmadas sin fecha y eventos posteriores al horizonte.

### D-UI-068 — Forecast advierte importes fuera de curva

La Caja proyectada debe acompañarse de advertencia si existen compromisos confirmados sin fecha.

### D-UI-069 — Debe poder explicarse por qué cambió Forecast

Real sustituye previsión, pero la relación histórica sigue navegable.

### D-UI-070 — Diferencias de Cuenta se advierten en Forecast

La curva parte del saldo calculado y señala que existen diferencias abiertas, con CTA a revisar Cuentas.

### D-UI-071 — Resultado incierto no autoriza repetición ciega

Antes de reintentar una operación monetaria se recupera/verifica el estado real.

### D-UI-072 — Caja es la vista canónica del dinero

Cobros, Pagos, Retiros y Transferencias tienen sus módulos funcionales, pero el Movimiento monetario se consulta canónicamente desde Caja.

---

## 9. Comisiones

### D-UI-073 — Comisión y Obligación fiscal existen antes del Pago

Representan compromisos confirmados; solo Payment reduce Caja.

### D-UI-074 — Comisiones e Impuestos reutilizan Payment canónico

La UI puede llamarlos Pago de Comisión o Pago fiscal, pero no crea realidades monetarias paralelas.

### SCR-COM-001 — Resumen de Comisiones

KPIs: generadas del período, pagadas del período, pendientes actuales, ajustes y Vendedores con saldo. Selector temporal propio.

### D-UI-075 — Comisión potencial y generada no se mezclan

La potencial pertenece al Forecast; la generada es obligación confirmada.

### SCR-COM-002 — Pendientes

Unidad: obligación de Comisión trazable a Vendedor, Venta y Cobro. Muestra base neta, porcentaje congelado, generado, Pagos, saldo y ajustes.

Permite seleccionar varias Comisiones compatibles para registrar un Payment único con Allocations explícitas.

### D-UI-076 — Pagar Comisión no modifica Venta ni Cobro

Reduce saldo de Comisión y Caja, conservando `Venta → Cobro → Comisión → Payment → Movimiento`.

### SCR-COM-003 — Pagadas

Historial de Comisiones liquidadas con Venta/Cobro origen y Payments aplicados.

### SCR-COM-004 — Por Vendedor

Muestra vendido neto, Cobros, Comisión generada, pagada, pendiente, ajustes y porcentaje vigente.

### D-UI-077 — Porcentaje vigente y porcentaje histórico son diferentes

Cada Venta conserva el snapshot aplicable al confirmarse.

### SCR-COM-005 — Detalle de Comisión

Debe reconstruir cálculo: Venta, Cobro, Allocation, neto reconocido, porcentaje, acumulado previo, incremento, ajustes, Pagos y saldo.

### D-UI-078 — El cálculo de Comisión es explicable

No basta mostrar el importe final sin base y porcentaje.

### SCR-COM-006 — Ajustes

Muestra CommissionAdjustments por chargeback, devolución, reducción de Venta, reasignación o corrección.

### D-UI-079 — Comisión ya pagada no se corrige borrando Payment

Surge un saldo de ajuste/compensación frente al Vendedor cuando corresponda.

---

## 10. Impuestos

### D-UI-080 — Estimación y deuda fiscal confirmada son secciones distintas

Nunca se mezclan bajo `Impuestos a pagar` sin certeza explícita.

### SCR-TAX-001 — Resumen de Impuestos

Estimaciones: IVA débito, crédito, neto y potencial pendiente de facturación. Confirmado: deuda pendiente, vencida, próximos vencimientos, Pagos y saldo fiscal a favor.

### D-UI-081 — IVA potencial pendiente de facturar queda separado

No se suma silenciosamente al IVA documentado como si tuviera misma certeza.

### SCR-TAX-002 — Estimaciones

Debe permitir drill-down a Facturas emitidas, Facturas recibidas computables y Ventas pendientes de facturar.

### D-UI-082 — Toda estimación expone componentes

El usuario debe poder reconstruir la cifra.

Si IVA crédito > débito, se muestra `Saldo estimado a favor`, no ingreso.

### SCR-TAX-003 — Obligaciones

Lista: concepto, período, original, rectificaciones, vigente, pagado, saldo, vencimiento, estado de Pago/vencimiento y evidencia.

### UI-ACT-TAX-001 — Registrar Obligación fiscal

Campos: concepto, período, importe confirmado, vencimiento, fecha de reconocimiento, evidencia y nota. Vista previa: obligación, Caja comprometida, Forecast y `Caja actual: sin cambio`.

### D-UI-083 — Confirmar obligación sustituye estimación equivalente sin borrar historia

Se conserva estimado vs confirmado y desviación, evitando doble impacto.

### SCR-TAX-004 — Detalle de Obligación fiscal

Identidad, original, rectificaciones, vigente, Pagos, saldo, vencimiento, estimación antecedente, evidencia e historial.

### UI-ACT-TAX-002 — Registrar Pago fiscal

Muestra dinero, Cuenta, reducción de obligación y `Gasto operativo: sin cambio`.

### D-UI-084 — Pago fiscal no crea Gasto operativo duplicado

Solo reduce Caja y obligación fiscal.

### D-UI-085 — Rectificación no elimina Pagos históricos

Si una reducción deja pagado > vigente, surge saldo fiscal a favor. Un reintegro real requiere entrada monetaria separada.

### SCR-TAX-005 — Pagos fiscales

Vista funcional de Payments aplicados a Obligaciones fiscales, enlazando al Payment/Movimiento canónico.

---

## 11. Socios

### D-UI-086 — Retiro no es obligación pendiente en MVP

PartnerWithdrawal oficial existe solo cuando el dinero efectivamente salió.

### D-UI-087 — Retiro no es Gasto operativo

Reduce Caja, aparece en Socios y Caja/Movimientos, sin aumentar Gasto ni CxP.

### SCR-PART-001 — Resumen de Socios

Métricas por período: Retiros totales, cantidad, por Socio y evolución.

### SCR-WITH-001 — Retiros

Lista: fecha, Socio, importe, Cuenta, referencia, Movimiento, evidencia y correcciones.

### UI-ACT-WITH-001 — Registrar Retiro

Campos: Socio, importe, fecha, Cuenta, referencia y evidencia. Vista previa: `Caja -$X`, `Retiros +$X`, `Gasto operativo sin cambio`, `CxP sin cambio`.

Si parte de Movimiento existente, se reutiliza sin volver a reducir Caja.

### D-UI-088 — Clasificar Movimiento como Retiro muestra `Caja: sin cambio`

### SCR-WITH-002 — Detalle de Retiro

Socio, importe, fecha, Cuenta, Movimiento, referencia, origen, evidencia, Conciliación, correcciones e historial.

### SCR-PART-002 — Socios

Lista básica con Socio, estado, Retiros del período/históricos y última operación.

### SCR-PART-003 — Detalle de Socio

Identidad mínima, Retiros, evidencia e historial. Fuera de MVP: cap table, participaciones, aportes de capital, dividendos formales y contabilidad patrimonial completa.

### D-UI-089 — Sin datos e importe cero son diferentes

Especialmente en Impuestos y métricas derivadas.

### D-UI-090 — Vendedor ve cálculo propio sin finanzas ajenas

Puede entender su Comisión sin acceder a Caja global ni información de otros Vendedores.

### D-UI-091 — Comisiones, Impuestos y Socios mantienen identidad separada

No se reclasifican como `Gasto` solo para simplificar reportes.

---

## 12. Documentos

### D-UI-092 — Documento no equivale a operación financiera

Cargar evidencia no crea por sí solo Venta, Gasto, Cobro, Pago, Movimiento u obligación.

### D-UI-093 — Procesar Documento tampoco lo convierte en verdad financiera

Secuencia: Documento → procesamiento → interpretación/propuesta → revisión → hecho confirmado.

### SCR-DOC-001 — Todos los Documentos

Lista: recepción, archivo, clasificación, contraparte, procesamiento, vinculación, origen, operación vinculada, incidencia y propuesta pendiente.

Filtros: fecha, clasificación, procesamiento, vinculación, origen, contraparte, tipo de operación, incidencia, propuesta IA y duplicado.

### SCR-DOC-002 — Sin vincular

Evidencia existente sin relación financiera suficiente.

### D-UI-094 — Sin vincular no implica error financiero

Se distingue de `Con incidencia`.

### SCR-DOC-003 — Con incidencias

Incluye error de procesamiento, extracción conflictiva, duplicado, clasificación dudosa, diferencia documental o propuesta pendiente; siempre explica el problema concreto.

### UI-ACT-DOC-001 — Cargar Documento

Puede iniciarse globalmente o desde un objeto. El contexto puede alimentar propuestas, pero no confirma automáticamente vínculos.

### D-UI-095 — Error de procesamiento no elimina Documento

Permite reintento, clasificación manual, carga manual de datos o vinculación.

### SCR-DOC-004 — Detalle de Documento

Incluye artefacto, metadatos, procesamiento, clasificación propuesta/confirmada, extracción estructurada, confianza cuando BASE-11 la defina, valores confirmados, objetos vinculados e historial.

### D-UI-096 — Dos accesos no producen dos Documentos

Facturas visibles desde módulo operativo y Documentos conservan la misma identidad.

### D-UI-097 — Documento no fuerza creación de operación faltante

Puede quedar pendiente o generar propuesta; el hecho requiere confirmación separada.

### D-UI-098 — Duplicado documental y monetario son riesgos distintos

Subir dos veces la misma evidencia no crea una segunda Invoice ni Movimiento.

---

## 13. Configuración

### D-UI-099 — Configuración no reescribe historia salvo regla explícita

Cambios afectan principalmente operaciones futuras.

### SCR-SET-001 — Empresa

Gestiona nombre/razón social, identificación fiscal y moneda base.

### D-UI-100 — Moneda base protegida cuando ya existe historia

Una vez existen operaciones financieras confirmadas, no se ofrece cambio ordinario de moneda.

### SCR-SET-002 — Fiscal / IVA

Incluye tratamiento básico, tasa predeterminada, tasas admitidas, parámetros del estimador e información necesaria para IVA crédito computable.

### D-UI-101 — Default fiscal no reescribe históricos

Cambiar IVA predeterminado solo precarga futuras operaciones.

### SCR-SET-003 — Usuarios y acceso

Lista usuarios, rol, estado y asociación económica. Roles MVP: Administrador, Operador administrativo, Vendedor y Socio/propietario.

### D-UI-102 — Sin constructor genérico de permisos en MVP

Se utilizan roles predefinidos.

### D-UI-103 — Usuario y Vendedor/Socio son identidades distintas

Inactivar acceso no elimina el rol económico ni su historia.

### SCR-SET-004 — Vendedores

Nombre, activo/inactivo, porcentaje de Comisión actual y Usuario asociado.

### D-UI-104 — Cambio de Comisión muestra impacto temporal

Aplica solo a nuevas Ventas; las existentes conservan snapshot.

### SCR-SET-005 — Cuentas financieras

Nombre, tipo, actividad, inclusión en Caja, saldo inicial y procedencia.

### D-UI-105 — Saldo inicial es un hecho explicable

Tiene importe, fecha y procedencia; no es saldo actual editable.

### D-UI-106 — Saldo calculado no se edita en Configuración

Diferencias se resuelven en Caja.

### SCR-SET-006 — Categorías

Crear, renombrar, inactivar y reactivar categorías analíticas.

### D-UI-107 — Inactivar Categoría no reclasifica historia

### SCR-SET-007 — Gastos recurrentes

Configura reglas, mientras las ocurrencias se operan en Gastos > Recurrentes.

Campos mínimos: nombre, Proveedor opcional, categoría, importe esperado, frecuencia, fecha ancla, vencimiento esperado/regla y estado.

Frecuencias MVP: mensual, trimestral, semestral, anual.

### D-UI-108 — Regla de fin de mes determinista

Si el día ancla no existe, se usa el último día calendario del mes.

### D-UI-109 — Cambiar regla recurrente no reescribe ocurrencias pasadas

Las previsiones históricas mantienen el valor utilizado.

### D-UI-110 — Configuración sensible exige confirmación semántica

Ejemplos: `Cambiar comisión a 15%`, `Excluir cuenta de Caja`, `Inactivar vendedor`, `Cambiar IVA predeterminado`.

### D-UI-111 — Acciones no autorizadas se ocultan

Las rutas directas sin permiso muestran `Sin permiso` sin filtrar información sensible.

---

## 14. Convenciones transversales de listas, formularios y detalles

### D-UI-112 — Buscar no modifica ni concilia

La búsqueda solo localiza o ayuda a seleccionar objetos.

### D-UI-113 — Captura rápida inicia el flujo canónico

Las reglas son las mismas sin importar desde dónde se inició.

### D-UI-114 — Prioridad de estados depende del contexto

La vista puede destacar un estado distinto sin modificar la realidad multidimensional.

### D-UI-115 — No se agregan certezas heterogéneas sin explicación

Confirmado + estimado no se presenta como un único total sin composición.

### D-UI-116 — Selector de actividad no modifica Caja actual

Aplica especialmente a Inicio.

### D-UI-117 — `Requiere revisión` siempre explica el motivo

### D-UI-118 — Toda lista define qué representa cada fila

Venta, posición de CxC, Invoice, Collection, CashMovement, evento de Forecast o tarea de Revisión son unidades diferentes.

### D-UI-119 — Identidad y estado sobreviven al responsive

En ancho estrecho se conserva objeto, importe, estado relevante y acceso al detalle.

### D-UI-120 — Filtros combinables

Se aplican por intersección salvo regla explícita.

### D-UI-121 — Filtro activo siempre visible

El usuario debe saber qué subconjunto está viendo.

### D-UI-122 — Dato ingresado y calculado se distinguen

Ejemplo Neto/IVA% ingresados vs IVA/Total calculados.

### D-UI-123 — Error de confirmación conserva datos cuando sea seguro

No obliga a reconstruir formularios extensos.

### D-UI-124 — Acciones aparentemente destructivas nombran la semántica real

`Cancelar`, `Revertir`, `Registrar ajuste`, no `Eliminar` para hechos financieros históricos.

### SCR-CONTEXT-001 — Historial contextual

Todo objeto material expone creación, confirmaciones, correcciones, Allocations, Conciliaciones, Documentos, Pagos/Cobros, ajustes, reversos, cambios de planificación, actor, canal y timestamps cuando apliquen.

### D-UI-125 — Historial humano y estado derivado son distintos

Un vencimiento por paso del tiempo no se atribuye falsamente a un usuario.

### SCR-CONTEXT-002 — Evidencia contextual

Desde el detalle se accede a Documentos, mensajes y referencias sin pasar primero por Documentos globales.

### D-UI-126 — Evidencia y auditoría son distintas

Evidencia: qué respalda el hecho. Auditoría: qué ocurrió en el sistema y quién actuó.

### D-UI-127 — Relaciones materiales son navegables

Venta → Cobro → Movimiento → Cuenta; Gasto → Pago; Factura → Documento; Comisión → Payment; etc.

### D-UI-128 — Se conserva contexto de procedencia cuando ayuda

Sin crear variantes del detalle canónico.

---

## 15. Estados transversales

Toda pantalla de datos contempla:

* Loading;
* Empty;
* No results;
* Processing;
* Recoverable error;
* Partial information;
* No permission.

### D-UI-129 — Error técnico y conflicto financiero son diferentes

Un timeout, un duplicado o un saldo que cambió durante la edición requieren respuestas distintas.

### D-UI-130 — Toda acción material debe soportar idempotencia visible

Doble click, refresh, reenvío o timeout no deben crear duplicados financieros. Si el resultado es incierto, la UI verifica/recupera estado antes de sugerir repetir.

---

## 16. Permisos y visibilidad

### D-UI-131 — Permisos aplican a datos y acciones

No basta ocultar botones; la implementación deberá proteger también la operación y los datos.

**Administrador:** acceso completo.  
**Operador:** Inicio operativo, Revisión, Ventas, Gastos, Caja, Documentos; Comisiones/Impuestos según función; sin configuración sensible por defecto.  
**Vendedor:** Mis Ventas, Nueva Venta, Mis Cobros, Mis Comisiones y Documentos relacionados.  
**Socio/propietario:** lectura ejecutiva de Inicio, Caja, Forecast, Ventas, Gastos, Comisiones, Impuestos y Socios.

### D-UI-132 — Landing adaptada por rol

Administrador → Inicio completo; Operador → trabajo operativo/Revisión; Vendedor → su ciclo comercial; Socio → Inicio ejecutivo.

---

## 17. Responsive y accesibilidad funcional

### D-UI-133 — Ninguna acción crítica depende de hover

Debe ser utilizable sin cursor.

### D-UI-134 — Responsive no reduce controles de integridad

Allocations, confirmaciones e impacto financiero siguen siendo explícitos en móvil.

Principios funcionales de accesibilidad:

* controles identificables;
* etiquetas textuales de estado;
* errores asociados a campo/acción;
* no depender solo del color;
* importes con semántica clara;
* acciones con nombres inequívocos.

Los requisitos técnicos concretos se cierran posteriormente.

---

## 18. Convenciones de importes y fechas

### D-UI-135 — Moneda visible cuando el contexto pueda ser ambiguo

### D-UI-136 — Original, vigente, pagado/cobrado y saldo no son intercambiables

Cuando existan ajustes se muestran sus diferentes posiciones.

### D-UI-137 — Toda fecha material nombra su significado

Fecha económica, emisión, vencimiento, esperada de Cobro/Pago, Cobro, Pago, registro, observación y conciliación son conceptos distintos.

Toda cifra agregada indica período, corte u horizonte: `Ventas · Agosto 2026`, `Caja · ahora`, `Forecast · próximos 90 días`.

---

## 19. Inventario final de vistas

### Global

1. `SCR-GLOBAL-001` Shell principal
2. `SCR-GLOBAL-002` Navegación secundaria
3. `SCR-GLOBAL-003` Detalle canónico
4. `SCR-GLOBAL-004` Búsqueda global
5. `SCR-GLOBAL-005` Captura rápida

### Inicio y Revisión

6. `SCR-HOME-001` Inicio
7. `SCR-REV-001` Revisión
8. `SCR-REV-002` Elemento de Revisión
9. `SCR-REV-003` Contexto de resolución
10. `SCR-REV-004` Revisión vacía

### Ventas

11. `SCR-SAL-001` Resumen de Ventas
12. `SCR-SAL-002` Lista de Ventas
13. `SCR-SAL-003` Nueva Venta
14. `SCR-SAL-004` Detalle de Venta
15. `SCR-REC-001` Cuentas por cobrar
16. `SCR-INV-SAL-001` Facturas emitidas
17. `SCR-INV-SAL-002` Detalle de Factura emitida
18. `SCR-COL-001` Cobros
19. `SCR-COL-002` Registrar Cobro
20. `SCR-COL-003` Detalle de Cobro
21. `SCR-CUST-001` Clientes
22. `SCR-CUST-002` Detalle de Cliente

### Gastos

23. `SCR-EXP-001` Resumen de Gastos
24. `SCR-EXP-002` Lista de Gastos
25. `SCR-EXP-003` Nuevo Gasto
26. `SCR-EXP-004` Detalle de Gasto
27. `SCR-PAYABLE-001` Cuentas por pagar
28. `SCR-INV-EXP-001` Facturas recibidas
29. `SCR-INV-EXP-002` Detalle de Factura recibida
30. `SCR-PAY-001` Pagos
31. `SCR-PAY-002` Registrar Pago
32. `SCR-PAY-003` Detalle de Pago
33. `SCR-RECUR-001` Gastos recurrentes
34. `SCR-RECUR-002` Ocurrencias recurrentes
35. `SCR-SUP-001` Proveedores
36. `SCR-SUP-002` Detalle de Proveedor

### Caja

37. `SCR-CASH-001` Resumen de Caja
38. `SCR-ACC-001` Cuentas financieras
39. `SCR-ACC-002` Detalle de Cuenta
40. `SCR-CASHMOV-001` Movimientos
41. `SCR-CASHMOV-002` Importar Movimientos
42. `SCR-CASHMOV-003` Detalle de Movimiento
43. `SCR-TRF-001` Transferencias
44. `SCR-TRF-002` Registrar Transferencia
45. `SCR-TRF-003` Detalle de Transferencia
46. `SCR-ACCREC-001` Conciliación de Cuenta
47. `SCR-CASHADJ-001` Ajuste de Caja contextual

### Forecast

48. `SCR-FC-001` Proyección
49. `SCR-FC-002` Entradas esperadas
50. `SCR-FC-003` Salidas esperadas
51. `SCR-FC-004` Sin fecha / fuera de curva

### Comisiones

52. `SCR-COM-001` Resumen de Comisiones
53. `SCR-COM-002` Pendientes
54. `SCR-COM-003` Pagadas
55. `SCR-COM-004` Por Vendedor
56. `SCR-COM-005` Detalle de Comisión
57. `SCR-COM-006` Ajustes

### Impuestos

58. `SCR-TAX-001` Resumen de Impuestos
59. `SCR-TAX-002` Estimaciones
60. `SCR-TAX-003` Obligaciones
61. `SCR-TAX-004` Detalle de Obligación fiscal
62. `SCR-TAX-005` Pagos fiscales

### Socios

63. `SCR-PART-001` Resumen de Socios
64. `SCR-WITH-001` Retiros
65. `SCR-WITH-002` Detalle de Retiro
66. `SCR-PART-002` Socios
67. `SCR-PART-003` Detalle de Socio

### Documentos

68. `SCR-DOC-001` Todos los Documentos
69. `SCR-DOC-002` Sin vincular
70. `SCR-DOC-003` Con incidencias
71. `SCR-DOC-004` Detalle de Documento

### Configuración

72. `SCR-SET-001` Empresa
73. `SCR-SET-002` Fiscal / IVA
74. `SCR-SET-003` Usuarios y acceso
75. `SCR-SET-004` Vendedores
76. `SCR-SET-005` Cuentas financieras
77. `SCR-SET-006` Categorías
78. `SCR-SET-007` Gastos recurrentes

### Contextuales

79. `SCR-CONTEXT-001` Historial
80. `SCR-CONTEXT-002` Evidencia

---

## 20. Acciones principales con ID estable

* `UI-ACT-SAL-001` Confirmar Venta
* `UI-ACT-COL-001` Confirmar Cobro nuevo
* `UI-ACT-COL-002` Clasificar Movimiento como Cobro
* `UI-ACT-EXP-001` Confirmar Gasto
* `UI-ACT-PAY-001` Confirmar Pago nuevo
* `UI-ACT-PAY-002` Clasificar Movimiento como Pago
* `UI-ACT-RECUR-001` Materializar ocurrencia
* `UI-ACT-RECUR-002` Omitir ocurrencia
* `UI-ACT-CASH-001` Importar Movimientos
* `UI-ACT-TRF-001` Confirmar Transferencia
* `UI-ACT-TAX-001` Registrar Obligación fiscal
* `UI-ACT-TAX-002` Registrar Pago fiscal
* `UI-ACT-WITH-001` Registrar Retiro
* `UI-ACT-DOC-001` Cargar Documento

### D-UI-138 — IDs funcionales sobreviven al diseño visual

Claude Design puede redefinir layouts y componentes, pero no el significado de `SCR-*`, `D-UI-*` o `UI-ACT-*` sin registrar una nueva decisión de producto.

---

## 21. Criterios de completitud de una pantalla

Antes de considerarla implementable debe conocerse:

1. propósito;
2. actor autorizado;
3. objeto/unidad principal;
4. información mostrada;
5. estados;
6. filtros;
7. acción primaria;
8. acciones secundarias;
9. confirmaciones materiales;
10. impacto financiero;
11. relaciones navegables;
12. estado vacío;
13. sin resultados;
14. loading/procesamiento;
15. error;
16. permisos;
17. historial/evidencia cuando corresponda.

### D-UI-139 — Implementación no crea nuevas reglas financieras implícitas

Si diseño o desarrollo encuentra una ambigüedad financiera, debe resolverse contra la baseline o registrarse como nueva decisión. No se decide localmente en UI/backend por conveniencia.

---

## 22. Resultado de CPY-BASE-09

Quedan funcionalmente especificados:

* Shell global;
* Inicio;
* Revisión;
* Ventas;
* Gastos;
* Caja;
* Forecast;
* Comisiones;
* Impuestos;
* Socios;
* Documentos;
* Configuración;
* reglas transversales de listas, formularios, detalles, estados, permisos, responsive, importes, fechas, evidencia e historial.

El inventario final contiene **80 vistas/contextos funcionales** con IDs estables y las acciones materiales principales con `UI-ACT-*`.

**Estado:** CPY-BASE-09 cerrado para baseline inicial v0.1.

Las siguientes etapas son:

* CPY-BASE-10 — WhatsApp;
* CPY-BASE-11 — IA y políticas de confianza;
* CPY-BASE-12 — Documentos, evidencia, auditoría y requisitos operativos asociados;
* CPY-BASE-13 — Requisitos no funcionales y arquitectura técnica;
* CPY-BASE-14 — Roadmap, épicas, issues, dependencias y plan de implementación.

<!-- END CPY-BASE-09 v0.1 -->


---

## FUENTE CPY-BASE-10 v0.1

**Archivo original:** `10_whatsapp_v0.1.md`

<!-- BEGIN CPY-BASE-10 v0.1 -->

# ControlPyme AI — WhatsApp

**Documento:** CPY-BASE-10  
**Versión:** 0.1  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-08-31  
**Dependencias:** CPY-BASE-01 a CPY-BASE-09

---

# 1. Objetivo

Definir WhatsApp como canal operativo de ControlPyme AI para captura rápida, recepción de documentos/evidencia, consulta de información financiera autorizada y confirmación de determinadas operaciones simples.

WhatsApp no introduce un dominio paralelo ni reglas financieras propias. Toda operación capturada o consultada por este canal debe utilizar las mismas entidades, reglas, estados, permisos, trazabilidad y proyecciones que la aplicación web.

El objetivo del canal es reducir fricción en situaciones móviles y operativas sin sacrificar integridad financiera.

Flujo general:

```text
mensaje / audio / archivo
          ↓
       evidencia
          ↓
 interpretación / extracción
          ↓
       propuesta
          ↓
 completar / desambiguar
          ↓
 resumen + impacto financiero
          ↓
      confirmación
          ↓
 validación determinista de dominio
          ↓
     hecho oficial
          ↓
 recibo conversacional / revisión
```

---

# 2. Límites del canal

WhatsApp es una interfaz rápida de captura y consulta.

No sustituye a la web como espacio principal para:

- administración;
- configuración;
- revisión compleja;
- conciliación N:M compleja;
- correcciones materiales;
- ajustes y reversos;
- importaciones masivas;
- gestión estructural de usuarios, cuentas o reglas financieras.

## D-WA-001 — WhatsApp es una interfaz, no una fuente de verdad distinta

No existen conceptualmente una `Venta de WhatsApp`, un `Gasto de WhatsApp` o un `Cobro de WhatsApp`.

Existe una Venta, Gasto, Cobro u otro hecho cuyo canal de origen puede ser WhatsApp.

## D-WA-002 — WhatsApp prioriza captura y consulta

El canal se optimiza para cuatro verbos:

- informar;
- adjuntar;
- consultar;
- confirmar.

No se intenta reproducir toda la aplicación web dentro de una conversación.

## D-WA-003 — Lenguaje natural como interfaz principal

El usuario no necesita memorizar comandos formales.

Ejemplos válidos:

> Juan Pérez, 330000 + IVA, publicidad shopping + Carlos Paz, 30 días.

> Gestoría agosto, 200000, vence el 10/09.

> Acme pagó 150000 hoy en Galicia.

> ¿Cuánto nos debe Acme?

Los comandos explícitos pueden existir como atajos, pero no constituyen la UX primaria.

## D-WA-004 — La intención no crea verdad financiera

Un mensaje libre puede constituir evidencia y contexto para interpretación, pero no un hecho financiero confirmado.

## D-WA-005 — En el MVP toda operación financiera interpretada requiere confirmación explícita

Ninguna Venta, Gasto, Cobro, Pago, Factura estructurada, conciliación o imputación material propuesta a partir de lenguaje natural, OCR o audio se confirma automáticamente.

CPY-BASE-11 podrá definir políticas futuras de confianza, pero no altera esta regla del MVP salvo revisión explícita de la baseline.

---

# 3. Identidad, actor y permisos

## D-WA-006 — La identidad de WhatsApp debe estar vinculada a un Usuario autorizado

La identidad operativa se resuelve como:

```text
identidad WhatsApp
       ↓
Usuario ControlPyme
       ↓
Empresa
       ↓
rol / permisos
       ↓
acciones y datos permitidos
```

El nombre del perfil, texto del mensaje o afirmaciones del usuario no son mecanismos de autorización.

## D-WA-007 — Un número desconocido no accede a información financiera

Un remitente no vinculado:

- no recibe cifras financieras;
- no crea hechos oficiales;
- no obtiene información sobre existencia de clientes, cuentas u operaciones.

Debe ser vinculado mediante un flujo autenticado/administrativo externo a la conversación financiera ordinaria.

## D-WA-008 — WhatsApp respeta exactamente el alcance del actor

Los permisos se evalúan antes de consultar información y antes de ejecutar acciones.

### Administrador

Puede, según alcance funcional del MVP:

- registrar Ventas y Gastos;
- registrar Cobros y Pagos;
- enviar/confirmar Documentos y Facturas;
- realizar conciliaciones simples;
- consultar Ventas, Gastos, Caja, Forecast, Comisiones, Impuestos y Revisión;
- recibir enlaces para resolver operaciones complejas en Web.

### Operador administrativo

Puede, según permisos configurados:

- registrar/cargar Facturas;
- registrar Gastos, Cobros y Pagos;
- aportar Documentos;
- realizar imputaciones/conciliaciones operativas simples;
- consultar información operacional autorizada.

No obtiene por defecto permisos estructurales o sensibles de Administrador.

### Vendedor

Puede:

- informar nuevas Ventas;
- consultar sus Ventas;
- consultar Cobros relacionados con sus Ventas;
- consultar sus Comisiones;
- aportar documentación relacionada.

No puede acceder por defecto a:

- Caja global;
- CxC global;
- Gastos;
- proveedores;
- impuestos;
- Socios;
- información de otros vendedores;
- configuración.

### Socio / propietario

Perfil principalmente de lectura ejecutiva conforme a permisos:

- Caja;
- Forecast;
- Ventas;
- Gastos;
- Comisiones;
- Impuestos;
- Retiros.

No implica capacidad operativa para registrar o corregir hechos.

---

# 4. Matriz funcional del MVP

| Capacidad | Admin | Operador | Vendedor | Socio |
|---|:---:|:---:|:---:|:---:|
| Registrar Venta | Sí | Según permiso | Sí | No |
| Consultar Ventas | Sí | Sí | Solo propias | Lectura |
| Consultar CxC | Sí | Sí | Solo ámbito propio | Lectura |
| Registrar Gasto | Sí | Sí | No | No |
| Consultar Gastos/CxP | Sí | Sí | No | Lectura |
| Enviar Documento | Sí | Sí | Ámbito propio | Según permiso |
| Registrar Factura emitida | Sí | Sí | No como hecho oficial | No |
| Registrar Factura recibida | Sí | Sí | No | No |
| Registrar Cobro | Sí | Sí | No | No |
| Registrar Pago | Sí | Sí | No | No |
| Consultar Cobros | Sí | Sí | Propios | Lectura |
| Consultar Comisiones | Sí | Según permiso | Solo propias | Lectura |
| Consultar Caja | Sí | Según permiso | No | Sí |
| Consultar Forecast | Sí | Según permiso | No | Sí |
| Consultar Revisión | Sí | Sí | Solo incidencias propias cuando corresponda | No |
| Transferencia entre cuentas | Web MVP | Web MVP | No | No |
| Registrar Retiro | Web MVP | No | No | No |
| Crear Obligación fiscal | Web MVP | No | No | No |
| Ajustes/reversos | Web | Web según permiso | No | No |
| Conciliación compleja | Web | Web | No | No |
| Configuración | Web | Web limitada | No | No |

## D-WA-009 — El contexto puede ayudar a interpretar, pero no sustituir datos materiales

Una respuesta posterior puede completar una captura anterior cuando la referencia es inequívoca.

Ejemplo:

> Acme pagó 200000.

> ¿En qué cuenta entró?

> Galicia.

La respuesta `Galicia` puede completar el Cobro porque existe un único contexto activo compatible.

## D-WA-010 — Cada confirmación está ligada a una propuesta concreta

Una respuesta como `Sí` solo puede confirmar una propuesta material específica y enfocada.

La confirmación debe referenciar conceptualmente:

- Proposal concreta;
- versión concreta;
- actor concreto;
- operación concreta.

## D-WA-011 — Solo una propuesta material puede estar enfocada para confirmación corta

Pueden existir propuestas suspendidas, pero únicamente una puede aceptar respuestas cortas como `sí`, `confirmar`, `dale` o equivalentes.

---

# 5. Entradas admitidas

## D-WA-012 — Cobros y Pagos requieren Cuenta financiera explícita cuando crean dinero nuevo

No se utiliza una Cuenta financiera por defecto de forma silenciosa.

Un Cobro nuevo requiere como mínimo información suficiente sobre:

- importe;
- fecha monetaria;
- Cuenta;
- cliente/origen identificable o confirmación de que queda no imputado.

Un Pago nuevo requiere:

- importe;
- fecha monetaria;
- Cuenta;
- contraparte/obligación cuando corresponda o confirmación de que queda no imputado.

## D-WA-013 — Toda operación monetaria muestra impacto de Caja antes de confirmar

Ejemplo:

```text
Cobro propuesto
Cliente: Acme
Importe: $200.000
Cuenta: Galicia
Aplicación: Venta Campaña septiembre

Impacto
Caja Galicia: +$200.000
CxC: -$200.000
Comisión generada: +$16.529
```

Los importes derivados provienen del dominio determinista.

## D-WA-014 — Si el dinero ya está registrado, debe mostrarse `Caja: sin cambio`

Cuando se clasifica, concilia o imputa un Movimiento ya existente, la conversación debe indicar que la realidad monetaria no volverá a registrarse.

## D-WA-015 — Todo archivo recibido nace como Documento/Evidencia

Un PDF o imagen no equivale automáticamente a Factura, Gasto, Cobro o Pago.

## D-WA-016 — El texto que acompaña un archivo aporta contexto, no autoridad

Puede mejorar clasificación o matching, pero no sustituye extracción, reglas ni confirmación.

---

# 6. Contrato conversacional general

## D-WA-017 — Toda operación material sigue fases explícitas

```text
CAPTURA
  ↓
INTERPRETACIÓN
  ↓
COMPLETADO / DESAMBIGUACIÓN
  ↓
RESUMEN + IMPACTO
  ↓
CONFIRMACIÓN
  ↓
VALIDACIÓN DE DOMINIO
  ↓
RESULTADO
```

## D-WA-018 — Preguntar únicamente por información necesaria

WhatsApp no debe transformar una captura rápida en un formulario conversacional innecesario.

Debe preguntar por un dato únicamente si:

- es obligatorio para la operación;
- no puede derivarse determinísticamente;
- no puede inferirse de forma segura y revisable;
- existe ambigüedad material.

## D-WA-019 — La IA interpreta; el dominio calcula reglas financieras

La IA puede proponer:

- contraparte;
- descripción;
- importe informado;
- IVA expresado;
- fechas;
- Cuenta mencionada;
- candidatos de relación.

El dominio determina, entre otros:

- total oficial;
- saldo pendiente;
- estado;
- Comisión;
- impacto CxC/CxP;
- saldo de Cuenta;
- impacto de Caja;
- validez de Allocation.

---

# 7. Datos faltantes y ambigüedad

## D-WA-020 — Distinguir conocido, inferible y desconocido

### Conocido

El usuario lo informó o existe un dato inequívoco en contexto.

### Inferible y revisable

Ejemplo: `hoy` puede proponerse como fecha económica/monetaria cuando corresponde y mostrarse antes de confirmar.

### Materialmente desconocido

Debe preguntarse.

Ejemplo: Cuenta financiera de un Cobro cuando existen varias y ninguna fue indicada.

## D-WA-021 — No inventar contrapartes

Si existen múltiples clientes/proveedores candidatos plausibles, se presenta una desambiguación.

## D-WA-022 — Crear una contraparte nueva requiere intención explícita

Si no existe coincidencia, el sistema puede proponer crear Cliente/Proveedor básico cuando el rol lo permita, pero no lo hace silenciosamente.

## D-WA-023 — Una ambigüedad que modifica dinero obliga a aclarar

Ejemplo:

> Acme, campaña, 450000.

Si no se sabe si $450.000 es Neto + IVA o Total con IVA incluido, se pregunta antes de generar el resumen final.

## D-WA-024 — Una corrección material invalida el resumen anterior

Si el usuario modifica importe, contraparte, Cuenta, fecha monetaria, Venta/Gasto destino u otro dato material, se crea una nueva versión de la propuesta y debe mostrarse un nuevo resumen antes de confirmar.

---

# 8. Flujos de Venta

## WA-FLOW-SAL-001 — Venta completa

Entrada:

> Acme, 330000 + IVA, campaña septiembre, 30 días.

Interpretación:

- Cliente: Acme;
- Vendedor: derivado del actor cuando corresponda;
- Neto: $330.000;
- IVA: según dato/configuración aplicable;
- Total: calculado;
- fecha económica;
- vencimiento;
- descripción.

Resumen previo:

```text
Venta propuesta
Cliente: Acme
Concepto: Campaña septiembre
Neto: $330.000
IVA 21%: $69.300
Total: $399.300
Vencimiento: 30/09/2026
Vendedor: Carlos
Comisión aplicable: 10% sobre neto al cobrarse

Impacto
Vendido neto: +$330.000
CxC: +$399.300
Caja: sin cambio
Comisión generada: $0
```

Al confirmar:

- se crea Sale confirmada;
- queda pendiente de facturación;
- queda pendiente de Cobro;
- se congela la regla de Comisión;
- no se crea Invoice;
- no se crea Collection;
- no se crea CashMovement;
- no se genera Comisión ganada.

## WA-FLOW-SAL-002 — Venta incompleta

Si falta un dato material, se pregunta solo por ese dato y se presenta posteriormente el resumen completo.

## WA-FLOW-SAL-003 — Corrección antes de confirmar

La versión anterior de la Proposal queda sustituida operativamente. Se conserva historial suficiente para auditoría conforme a CPY-BASE-11/12.

---

# 9. Flujos de Gasto

## WA-FLOW-EXP-001 — Registrar Gasto

Entrada:

> Hosting agosto, DigitalOcean, 145000, vence 5 de septiembre.

Resumen:

```text
Gasto propuesto
Proveedor: DigitalOcean
Concepto: Hosting agosto
Total: $145.000
Vencimiento: 05/09/2026
Categoría propuesta: Software

Impacto
Gasto: +$145.000
CxP: +$145.000
Caja: sin cambio
```

Al confirmar:

- se crea Expense;
- aumenta CxP;
- alimenta Forecast;
- no se crea Payment;
- no cambia Caja.

---

# 10. Flujos de Cobro

## D-WA-025 — No imputar automáticamente ante ambigüedad material

Si un cliente tiene varias Ventas compatibles y no existe una única relación suficientemente clara, el sistema pregunta o permite registrar el Cobro sin imputación.

## WA-FLOW-COL-001 — Cobro sobre Venta inequívoca

Entrada:

> Acme pagó 200000 de la campaña septiembre hoy en Galicia.

Resumen:

```text
Cobro propuesto
Cliente: Acme
Importe: $200.000
Cuenta: Galicia
Fecha: 31/08/2026
Aplicar a: Campaña septiembre

Impacto
Caja Galicia: +$200.000
CxC: -$200.000
Saldo restante: $199.300
Comisión generada: cálculo determinista
```

Al confirmar:

- se crea Collection;
- se crea o reutiliza CashMovement;
- se crea Allocation;
- se recalcula CxC;
- se genera Comisión derivada.

## WA-FLOW-COL-002 — Varias Ventas candidatas

El sistema muestra un conjunto reducido y claramente identificable de candidatos y solicita selección.

Si la decisión requiere distribución compleja, se deriva a Web.

## D-WA-026 — Puede confirmarse un Cobro identificado pero no imputado

Entrada:

> Acme transfirió 500000 a Galicia. No sé qué está pagando.

Resumen:

```text
Cobro sin imputar
Cliente: Acme
Importe: $500.000
Cuenta: Galicia

Impacto
Caja Galicia: +$500.000
CxC: sin cambio por ahora
Comisión: $0 por ahora
```

Al confirmar:

- Caja aumenta;
- el Cobro queda sin imputar;
- no se reduce CxC;
- no se genera Comisión;
- puede alimentar Revisión si está pendiente de resolver.

## D-WA-027 — Allocations N:M complejas se resuelven en Web

WhatsApp puede registrar primero el dinero real sin imputar y luego derivar la distribución compleja al contexto web correspondiente.

---

# 11. Flujos de Pago

## WA-FLOW-PAY-001 — Pago de Gasto conocido

Entrada:

> Pagué 100000 de la gestoría por Galicia hoy.

Resumen:

```text
Pago propuesto
Proveedor: Gestoría X
Gasto: Gestoría agosto
Importe: $100.000
Cuenta: Galicia
Fecha: 31/08/2026

Impacto
Caja Galicia: -$100.000
CxP: -$100.000
Gasto económico: sin cambio
```

## WA-FLOW-PAY-002 — Pago sin obligación identificada

Puede registrarse Payment real sin imputación si se conoce suficientemente la realidad monetaria.

```text
Pago sin imputar
Proveedor: Proveedor X
Importe: $250.000
Cuenta: Galicia

Impacto
Caja Galicia: -$250.000
CxP: sin cambio por ahora
```

El excedente/no imputado conserva su semántica como anticipo/saldo a favor cuando se confirme ese significado.

---

# 12. Documentos y Facturas

## WA-FLOW-DOC-001 — Documento sin texto

1. se recibe archivo;
2. se conserva artefacto original;
3. se procesa;
4. se clasifica/extrae;
5. se crea Proposal cuando exista interpretación útil;
6. se solicita confirmación;
7. la relación con operaciones se confirma separadamente cuando corresponda.

## D-WA-028 — Confirmar datos de Factura y confirmar conciliación son actos distintos

Una Invoice puede estar correctamente estructurada y, a la vez, tener una asignación incorrecta.

La UX conversacional puede ejecutar ambos pasos consecutivamente, pero no fusiona sus decisiones de dominio.

## WA-FLOW-INV-001 — Factura emitida asociable a Venta

Primero se confirman:

- número;
- fecha de emisión;
- Cliente;
- Neto;
- IVA;
- Total.

Luego se puede proponer:

```text
Asignar $330.000 netos a Venta Campaña septiembre

Impacto
Facturado neto: +$330.000
CxC: sin cambio
Caja: sin cambio
```

## D-WA-029 — Factura recibida nunca crea silenciosamente un Gasto

Si no existe Gasto compatible, se puede proponer crear uno. Esa creación requiere su propia confirmación financiera.

## D-WA-030 — Texto y archivo pueden formar una misma captura contextual

Cuando la relación es inequívoca, el texto acompaña al archivo como contexto y evidencia adicional.

## D-WA-031 — Cada artefacto conserva identidad documental independiente

Factura PDF y comprobante JPG enviados juntos son dos Documentos, aunque se proponga relacionarlos con la misma operación.

---

# 13. Consultas financieras

## D-WA-032 — Las respuestas deben expresar semántica de la cifra

No responder `$8.200.000` a `¿Cuánto dinero tenemos?` si el actor tiene permiso para una lectura financiera completa.

Debe distinguir, cuando corresponda:

- Caja actual;
- Caja comprometida;
- Caja libre confirmada;
- Caja libre estimada y su horizonte.

## D-WA-033 — El período siempre queda explícito

Si el usuario no lo indica, se utiliza un default definido y se informa en la respuesta.

Defaults funcionales iniciales:

- actividad comercial: mes actual;
- Caja: posición actual;
- CxC/CxP: posición actual;
- Forecast: horizonte solicitado o base;
- vencimientos: fecha de corte actual.

## WA-QRY-SAL-001 — Ventas

Ejemplos:

> ¿Cuánto vendimos este mes?

> ¿Cuánto facturamos?

> ¿Cuánto cobrado tiene Acme?

## WA-QRY-REC-001 — CxC

Ejemplos:

> ¿Cuánto nos debe Acme?

> ¿Qué clientes están vencidos?

> ¿Cuánto hay vencido?

## WA-QRY-EXP-001 — Gastos/CxP

Ejemplos:

> ¿Cuánto queda por pagar?

> ¿Qué vence esta semana?

## WA-QRY-CASH-001 — Caja

Respuesta recomendada para actor autorizado:

```text
Caja actual: $8.200.000
Comprometida: $5.100.000
Libre confirmada: $3.100.000
Libre estimada · 30 días: $2.450.000
```

Si existen diferencias de Cuenta, deben mencionarse.

## WA-QRY-CASH-002 — Cuenta específica

Si existe saldo observado diferente del calculado, se muestran ambos y la diferencia.

## WA-QRY-FC-001 — Forecast

Las respuestas deben indicar horizonte y clase de certeza cuando sea relevante.

## WA-QRY-COM-001 — Comisión

El Vendedor consulta únicamente sus propias Comisiones.

## WA-QRY-TAX-001 — Impuestos

Una estimación debe expresarse como estimación, nunca como obligación confirmada.

## D-WA-034 — Los permisos también aplican a agregaciones

Un usuario no puede inferir información restringida pidiendo solamente totales, conteos o resúmenes sin detalle.

---

# 14. Referencias contextuales

## D-WA-035 — Una referencia contextual se utiliza solo si existe un candidato inequívoco

Expresiones como:

- esa Venta;
- la anterior;
- esa Factura;
- los $200.000;

solo se resuelven automáticamente cuando existe un único referente razonable en el contexto activo.

## D-WA-036 — El contexto remoto no resuelve operaciones materiales ambiguas

Una conversación histórica sobre Acme no permite asumir que `pagaron 100 mil` se refiere a Acme si no existe contexto activo inequívoco.

---

# 15. Confirmaciones y correcciones conversacionales

## D-WA-037 — Confirmación positiva

Se aceptan expresiones inequívocas como:

- Sí;
- Confirmar;
- Confirmalo;
- Correcto;
- Dale;

solo cuando existe una Proposal enfocada en estado de confirmación.

## D-WA-038 — Confirmación negativa

Expresiones como `No`, `Cancelar`, `No es correcto` no crean el hecho.

La Proposal puede quedar rechazada o pasar a corrección según intención.

## D-WA-039 — Una consulta no confirma

Si ante `¿Registrar cobro?` el usuario pregunta `¿Cuánto le queda debiendo?`, se responde la consulta y la Proposal continúa pendiente si todavía es segura.

## D-WA-040 — Cancelar Proposal no revierte hechos oficiales

`Cancelar` sobre una Proposal pendiente la descarta/rechaza.

`Cancelar` una Venta ya confirmada debe iniciar el mecanismo formal de corrección definido en CPY-BASE-06 y, en MVP, normalmente deriva a Web.

## D-WA-041 — Una consulta de lectura puede interrumpir temporalmente una captura sin destruirla

La Proposal puede quedar suspendida y luego reanudarse si el contexto continúa inequívoco.

## D-WA-042 — Dos operaciones nuevas no se mezclan

Puede haber varias Proposals suspendidas, pero una sola enfocada para confirmación corta.

Si hay más de una pendiente, el usuario debe seleccionar cuál continuar.

---

# 16. Idempotencia y recibo conversacional

## D-WA-043 — La retransmisión técnica de un mensaje no duplica operaciones

El sistema debe poder procesar idempotentemente el mismo evento externo.

## D-WA-044 — Idempotencia técnica no equivale a deduplicación económica

Dos mensajes distintos y dos movimientos reales iguales pueden representar dos hechos diferentes.

La igualdad de importe no es criterio suficiente de deduplicación.

## D-WA-045 — Toda operación confirmada devuelve recibo conversacional

Debe incluir, según contexto:

- tipo;
- contraparte;
- importe;
- Cuenta si existe movimiento;
- estado resultante;
- saldo restante;
- Comisión generada;
- referencia legible.

## D-WA-046 — Una operación solo se comunica como exitosa después de aceptación del dominio

No existe confirmación optimista.

# 17. Explicación de cifras

## D-WA-047 — Las respuestas financieras se construyen sobre datos del dominio

La IA interpreta la intención y formula el resultado; no inventa ni recalcula libremente la posición financiera.

## D-WA-048 — Toda cifra agregada informa período, corte u horizonte

Esto aplica a Ventas, Cobros, Gastos, Caja, CxC, CxP, Comisiones, Impuestos y Forecast.

## D-WA-049 — Los defaults temporales son explícitos

Se evita obligar a aclarar lo obvio, pero se informa qué período fue utilizado.

## D-WA-050 — WhatsApp debe poder explicar una cifra

Ejemplo:

> ¿Por qué tengo solo $2,45M libres?

El sistema puede descomponer:

- Caja actual;
- obligaciones confirmadas;
- Comisiones;
- impuestos;
- reservas estimadas.

Todos los componentes deben provenir de las proyecciones oficiales.

## D-WA-051 — WhatsApp resume; Web profundiza

Cuando el resultado es largo, el chat muestra resumen y primeros elementos relevantes, más acceso a la vista web filtrada.

---

# 18. Multiintención

## D-WA-052 — Un mensaje puede originar varias Proposals

Ejemplo:

> Vendí a Acme 330000 + IVA y ya me pagaron 100000 en Galicia.

Se detectan:

- Sale propuesta;
- Collection propuesta dependiente de la Sale.

## D-WA-053 — Hechos materiales distintos se confirman secuencialmente

No existe `Confirmar todo` para un conjunto heterogéneo de hechos financieros.

### WA-FLOW-MULTI-001 — Venta + Cobro

1. confirmar Sale;
2. validar resultado;
3. construir Proposal de Collection usando la Sale oficial;
4. confirmar Collection.

### WA-FLOW-MULTI-002 — Gasto + Pago

1. confirmar Expense;
2. confirmar Payment;
3. cada hecho conserva su efecto independiente.

Esto preserva la separación hecho económico ≠ dinero.

---

# 19. Audios

## D-WA-054 — Las notas de voz están soportadas como entrada del MVP

El audio puede utilizarse para registrar Ventas, Gastos u otras intenciones admitidas.

## D-WA-055 — Audio, transcripción e interpretación son evidencias/capas distintas

Conceptualmente:

```text
audio original
     ↓
transcripción
     ↓
interpretación estructurada
     ↓
Proposal
```

Una transcripción corregida no debe reemplazar silenciosamente el artefacto original.

## D-WA-056 — La confirmación financiera se muestra en texto estructurado

Aunque la entrada sea voz, importes y efectos se presentan textualmente antes de confirmar.

## D-WA-057 — Respuestas de voz quedan fuera del MVP

El canal responde textualmente para maximizar verificabilidad de importes, fechas y efectos financieros.

---

# 20. Archivos e imágenes

## D-WA-058 — Formatos funcionales mínimos: PDF e imagen/foto

Los formatos técnicos concretos se definirán en CPY-BASE-13.

## D-WA-059 — CSV/XLSX no forman parte de la importación por WhatsApp MVP

Las cargas estructuradas y masivas pertenecen a Web.

## D-WA-060 — Archivo no procesable sigue siendo Documento

Un archivo corrupto, ilegible o no interpretable no se pierde.

Queda almacenado y puede generar Revisión.

## D-WA-061 — Una foto puede utilizarse como Documento/Evidence

Ejemplos:

- Factura;
- ticket;
- recibo;
- comprobante.

## D-WA-062 — Una imagen no financiera no fuerza una Proposal financiera

Si no puede clasificarse con suficiente sentido, queda sin vincular o se informa que no pudo identificarse.

## D-WA-063 — Un mensaje reenviado no convierte a su autor original en actor autorizado

El actor de la operación es el Usuario vinculado al remitente actual. El contenido reenviado puede ser evidencia, no identidad/autorización.

---

# 21. Seguridad específica del canal

## D-WA-064 — Solo conversaciones 1:1 en el MVP

No se soportan operaciones financieras desde grupos, comunidades o chats colectivos.

## D-WA-065 — El número vinculado no otorga autoridad ilimitada

Cada acción vuelve a evaluar:

- Usuario;
- estado de acceso;
- Empresa;
- rol/permisos;
- acción solicitada.

## D-WA-066 — Vincular/cambiar número se gestiona fuera de la conversación financiera ordinaria

El usuario no puede reasignar identidad por simple mensaje.

## D-WA-067 — No revelar existencia de datos no autorizados

La restricción aplica a:

- importes;
- nombres;
- conteos;
- existencia de operaciones;
- agregaciones.

## D-WA-068 — El contenido del mensaje nunca escala permisos

Frases como `soy el dueño`, `me autorizó Juan` o `es urgente` no modifican autorización.

## D-WA-069 — Tener permiso en Web no implica que toda acción esté habilitada por WhatsApp

El canal puede restringir acciones por complejidad/riesgo incluso si el usuario podría ejecutarlas en Web.

---

# 22. WhatsApp ↔ Web

## D-WA-070 — Toda operación abre el mismo detalle canónico de Web

No existen detalles especiales por canal.

## D-WA-071 — WhatsApp puede entregar enlaces contextuales a Web

Ejemplos:

- resolver una conciliación compleja;
- revisar CxC vencida;
- distribuir un Cobro entre varias Ventas;
- abrir Documento con incidencia.

## D-WA-072 — El enlace transporta contexto, no autorización ni verdad financiera

Web vuelve a validar identidad, permisos, estado y reglas del dominio.

Los parámetros del enlace no son una fuente autorizada de importes o confirmaciones.

---

# 23. Capturas incompletas y Revisión

## D-WA-073 — Una captura incompleta nunca se convierte silenciosamente en hecho

Si falta Cuenta, importe, contraparte u otro dato obligatorio:

- puede existir Evidence;
- puede existir Proposal;
- no existe hecho oficial;
- Caja no cambia.

## D-WA-074 — El contexto conversacional puede expirar

Después de un período configurable de inactividad, respuestas cortas o pronombres dejan de poder resolver una captura antigua automáticamente.

El plazo exacto se define técnicamente en CPY-BASE-13.

## D-WA-075 — Proposal persistida y contexto conversacional son conceptos distintos

Una Proposal puede seguir pendiente en ControlPyme aunque el chat ya no tenga contexto seguro para continuar mediante `sí`, `esa`, `Galicia`, etc.

## D-WA-076 — Los problemas originados en WhatsApp utilizan la Revisión global

No existe una bandeja paralela de errores de WhatsApp.

## D-WA-077 — Un texto casual abandonado no contamina Revisión

Solo se crea pendiente cuando existe una condición operativa suficientemente definida que requiere intervención.

## D-WA-078 — Un Documento recibido persiste aunque se abandone la conversación

El artefacto ya existe como evidencia y puede aparecer en Revisión si queda sin clasificar/vincular.

## D-WA-079 — WhatsApp puede resolver pendientes simples

Ejemplo: aplicar un Cobro sin imputar a una única Venta inequívoca.

## D-WA-080 — Los pendientes complejos se resuelven en Web

Incluye:

- múltiples Allocations;
- diferencias materiales;
- documentos contradictorios;
- correcciones históricas;
- reversos;
- excepciones de CPY-BASE-06.

---

# 24. Mensajes proactivos

## D-WA-081 — Distinguir respuesta, continuación y notificación proactiva

### Respuesta

El usuario inicia y ControlPyme responde.

### Continuación

Termina un procesamiento iniciado por el usuario.

Ejemplo: finalizó OCR de un Documento enviado.

### Notificación proactiva

ControlPyme inicia un nuevo mensaje por un evento sin conversación activa.

## D-WA-082 — Las continuaciones de flujos iniciados por WhatsApp forman parte del MVP

Ejemplo:

> Procesé la Factura que enviaste. Encontré una Venta candidata.

## D-WA-083 — Las notificaciones proactivas del MVP se mantienen acotadas

Casos iniciales de alto valor:

### Vendedor

- Cobro registrado sobre una Venta propia;
- Comisión generada por ese Cobro.

### Administrador/Operador

- errores materiales de una operación iniciada por ellos;
- pendientes críticos relevantes, preferiblemente agrupados.

## D-WA-084 — Evitar spam operacional

Eventos masivos se resumen en un único mensaje con enlace a Revisión.

## D-WA-085 — Digests periódicos quedan fuera del núcleo obligatorio del MVP

Resumen diario/semanal, recordatorios configurables y scheduling general quedan para una iteración posterior.

---

# 25. Errores posteriores a confirmación

## D-WA-086 — Nunca afirmar éxito si no existe hecho oficial

Si el dominio rechaza la operación, el mensaje debe indicar explícitamente que no se produjo el cambio financiero.

## D-WA-087 — Reintentar una confirmación no puede duplicar realidad financiera

La combinación de evento, Proposal, versión, actor y resultado debe permitir reconocer ejecuciones repetidas.

La estrategia técnica se define en CPY-BASE-13.

---

# 26. Ayuda y comandos conversacionales

## D-WA-088 — `Ayuda` muestra capacidades según rol

No se anuncian funciones no autorizadas.

## D-WA-089 — Los comandos son atajos, no la UX primaria

Atajos iniciales conceptuales:

- Ayuda;
- Cancelar;
- Pendientes;
- Volver;
- Reanudar.

## D-WA-090 — Los comandos conversacionales no alteran el dominio por sí mismos

`Cancelar` una Proposal no cancela una Venta oficial.

`Volver` cambia la captura, no revierte hechos ya confirmados.

---

# 27. Respuestas que el asistente no debe inventar

## D-WA-091 — No inferir hechos futuros inexistentes

Pregunta:

> ¿Cuándo va a pagar Acme?

Si no hay fecha esperada:

> No tenemos una fecha esperada de Cobro registrada.

No se inventa una predicción.

## D-WA-092 — Estimación y obligación confirmada permanecen separadas

Ejemplo fiscal:

- `IVA neto estimado: $520.000` cuando solo existe estimación;
- `Obligación fiscal pendiente: $520.000` únicamente cuando existe obligación confirmada.

---

# 28. Modelo formal de interacción conversacional

El estado de una interacción de WhatsApp no debe confundirse con el estado de AIProposal ni con el ciclo de vida del hecho financiero.

Se introduce el concepto funcional **WAInteraction / Interacción conversacional** como estado operativo del canal.

No se decide todavía si debe persistirse como entidad técnica independiente; CPY-BASE-13 determinará su representación.

## D-WA-093 — Estado de conversación, Proposal y hecho financiero son dimensiones distintas

Ejemplo:

```text
WAInteraction = expirada
AIProposal = pendiente de revisión
Sale = todavía inexistente
```

O:

```text
WAInteraction = completada
AIProposal = aceptada
Sale = confirmada y posteriormente parcialmente cobrada
```

El cierre de una conversación nunca cierra el ciclo financiero de la operación.

---

# 29. WA-STATE — Estados de una interacción

## WA-STATE-001 — IDLE / Sin interacción material activa

No existe una captura material enfocada.

El usuario puede:

- iniciar una intención nueva;
- consultar;
- reanudar una Proposal accesible;
- pedir ayuda.

## WA-STATE-002 — INTERPRETING / Interpretando

El sistema está determinando intención, extrayendo datos o procesando entrada.

Este estado no implica verdad financiera.

Cuando el procesamiento técnico es asíncrono —por ejemplo OCR/transcripción— la interacción puede quedar esperando resultado sin bloquear otras consultas de lectura.

## WA-STATE-003 — COLLECTING / Completando datos

Existe una intención material identificada, pero faltan datos necesarios.

Ejemplo:

> Acme pagó $200.000.

Falta Cuenta.

Transiciones principales:

```text
COLLECTING → REVIEWING       datos suficientes
COLLECTING → DISAMBIGUATING  aparece ambigüedad
COLLECTING → SUSPENDED       nueva intención material
COLLECTING → CANCELLED       usuario cancela
COLLECTING → EXPIRED         contexto conversacional expira
```

## WA-STATE-004 — DISAMBIGUATING / Desambiguando

Hay más de un candidato válido o un dato material con varias interpretaciones.

Ejemplos:

- dos Clientes llamados de forma similar;
- varias Ventas abiertas;
- importe Neto vs Total;
- varias Cuentas posibles.

No se confirma hasta resolver la ambigüedad.

## WA-STATE-005 — REVIEWING / Presentando propuesta

La Proposal contiene datos suficientes para mostrar:

- qué se entendió;
- qué efectos producirá;
- qué certeza/candidatos intervinieron.

Después pasa normalmente a `AWAITING_CONFIRMATION`.

## WA-STATE-006 — AWAITING_CONFIRMATION / Esperando confirmación

Existe exactamente una versión enfocada de una Proposal material que puede recibir una confirmación corta.

Regla:

```text
short_confirmation_allowed = true
```

solo en este estado.

## WA-STATE-007 — EXECUTING / Ejecutando validación de dominio

El usuario confirmó y el sistema intenta ejecutar el comando correspondiente.

Durante este estado:

- no se comunica todavía éxito;
- un reintento se vincula a la misma ejecución idempotente;
- no se acepta otra confirmación de la misma versión como nueva operación.

## WA-STATE-008 — COMPLETED / Completada

La operación fue aceptada por el dominio o la consulta fue respondida completamente.

Si fue material, debe existir recibo/resultados trazables.

## WA-STATE-009 — CANCELLED / Cancelada

La interacción/propuesta enfocada fue cancelada o rechazada antes de crear el hecho correspondiente.

No revierte hechos previamente confirmados.

## WA-STATE-010 — SUSPENDED / Suspendida

La interacción mantiene información útil, pero perdió foco porque:

- comenzó otra intención material;
- se intercaló un flujo prioritario;
- el usuario decidió posponerla.

Una Proposal suspendida no acepta `sí` corto hasta volver a enfocarse.

## WA-STATE-011 — NEEDS_REVIEW / Requiere Revisión/Web

El flujo no puede resolverse de forma segura en conversación.

Ejemplos:

- Allocation N:M compleja;
- diferencia material;
- duplicado conflictivo;
- corrección histórica;
- reverso;
- Documento contradictorio.

La interacción ofrece contexto y acceso al objeto/pendiente canónico.

## WA-STATE-012 — FAILED / Fallida

La ejecución no pudo completarse.

Debe distinguirse entre:

- error técnico recuperable;
- rechazo de dominio;
- permiso insuficiente;
- conflicto de estado concurrente.

La respuesta debe aclarar si hubo o no efecto financiero.

## WA-STATE-013 — EXPIRED / Contexto expirado

La ventana de referencia conversacional dejó de ser segura.

Consecuencias:

- pronombres/respuestas cortas ya no resuelven automáticamente la interacción;
- la Proposal persistida puede seguir existiendo;
- puede reanudarse explícitamente mostrando nuevamente su resumen actualizado.

---

# 30. Máquina de estados conversacional

```text
                ┌───────────────┐
                │     IDLE      │
                └───────┬───────┘
                        │ nueva captura
                        ▼
                ┌───────────────┐
                │ INTERPRETING  │
                └───────┬───────┘
            ┌───────────┼─────────────┐
            │           │             │
          falta      ambigüedad    suficiente
            │           │             │
            ▼           ▼             ▼
      ┌──────────┐ ┌─────────────┐ ┌───────────┐
      │COLLECTING│ │DISAMBIGUATING│ │ REVIEWING │
      └────┬─────┘ └──────┬──────┘ └─────┬─────┘
           └───────────────┴───────────────┘
                            │
                            ▼
                ┌──────────────────────┐
                │AWAITING_CONFIRMATION │
                └──────────┬───────────┘
                    ┌──────┴──────┐
                 cancelar       confirmar
                    │              │
                    ▼              ▼
                CANCELLED       EXECUTING
                                   │
                            ┌──────┼─────────┐
                            │      │         │
                         éxito   conflicto  complejo
                            │      │         │
                            ▼      ▼         ▼
                       COMPLETED FAILED  NEEDS_REVIEW
```

Desde `COLLECTING`, `DISAMBIGUATING`, `REVIEWING` o `AWAITING_CONFIRMATION` una nueva intención material puede producir `SUSPENDED`.

Desde estados no terminales el contexto puede pasar a `EXPIRED` por inactividad.

---

# 31. Reglas del foco conversacional

## D-WA-094 — Existe como máximo una interacción material enfocada

Puede haber múltiples Proposal pendientes/suspendidas, pero solo una tiene `focus = active`.

## D-WA-095 — `Sí` solo es válido en `AWAITING_CONFIRMATION`

Fuera de ese estado, una respuesta afirmativa aislada no ejecuta operaciones financieras.

## D-WA-096 — Reanudar exige revalidar y volver a mostrar resumen

Una Proposal suspendida o con contexto expirado no se confirma directamente con la información histórica.

Al reanudar:

1. se revalida contra el dominio actual;
2. se recalculan impactos;
3. se muestra nuevamente el resumen;
4. se solicita una nueva confirmación.

## D-WA-097 — Una nueva intención material suspende la interacción enfocada si no es una corrección de ella

Ejemplo:

1. se está completando una Venta;
2. usuario inicia un Gasto;
3. la Venta pasa a `SUSPENDED`;
4. el Gasto obtiene foco.

## D-WA-098 — Una consulta de lectura puede ser una interacción lateral

Una consulta puede responderse sin necesariamente quitar foco material.

Después de responder, el sistema puede recordar de forma explícita qué dato/confirmación sigue pendiente.

## D-WA-099 — No más de una ejecución material concurrente por conversación

Mientras una operación está en `EXECUTING`, no se inicia una segunda ejecución financiera que dependa del mismo contexto.

Esto reduce carreras conversacionales; la concurrencia global entre usuarios se resuelve igualmente en el dominio.

---

# 32. Catálogo de intenciones

Las intenciones son una clasificación funcional del mensaje. No constituyen comandos técnicos ni APIs.

## 31.1 Intenciones de captura material

### WA-INTENT-SAL-001 — CREATE_SALE

Proponer una Venta.

### WA-INTENT-EXP-001 — CREATE_EXPENSE

Proponer un Gasto.

### WA-INTENT-COL-001 — CREATE_COLLECTION

Proponer un Cobro nuevo.

### WA-INTENT-PAY-001 — CREATE_PAYMENT

Proponer un Pago nuevo.

### WA-INTENT-DOC-001 — UPLOAD_DOCUMENT

Incorporar Documento/Evidence y procesarlo.

### WA-INTENT-INV-001 — CONFIRM_INVOICE_DATA

Confirmar datos estructurados de una Invoice extraída/propuesta.

### WA-INTENT-RECNC-001 — SIMPLE_RECONCILIATION

Confirmar una relación simple y explicable admitida por el canal.

### WA-INTENT-ALLOC-001 — SIMPLE_ALLOCATION

Aplicar un Cobro/Pago/Factura a un único destino o distribución trivial inequívoca permitida por el canal.

## 31.2 Intenciones de consulta

### WA-INTENT-QRY-001 — QUERY_SALES

Ventas, facturación, pendientes de facturar.

### WA-INTENT-QRY-002 — QUERY_RECEIVABLES

CxC, vencidos, fechas esperadas.

### WA-INTENT-QRY-003 — QUERY_COLLECTIONS

Cobros y saldos relacionados.

### WA-INTENT-QRY-004 — QUERY_EXPENSES

Gastos y categorías autorizadas.

### WA-INTENT-QRY-005 — QUERY_PAYABLES

CxP, vencimientos y próximos pagos.

### WA-INTENT-QRY-006 — QUERY_CASH

Caja actual, comprometida, libre y Cuentas, según permiso.

### WA-INTENT-QRY-007 — QUERY_FORECAST

Proyección y eventos relevantes.

### WA-INTENT-QRY-008 — QUERY_COMMISSIONS

Comisiones autorizadas.

### WA-INTENT-QRY-009 — QUERY_TAX

Estimaciones/obligaciones fiscales autorizadas.

### WA-INTENT-QRY-010 — QUERY_REVIEW

Pendientes de Revisión autorizados.

### WA-INTENT-QRY-011 — EXPLAIN_METRIC

Explicar composición de una cifra financiera.

## 31.3 Intenciones de control conversacional

### WA-INTENT-CTRL-001 — CONFIRM

Confirmar la Proposal enfocada.

### WA-INTENT-CTRL-002 — REJECT

Rechazar la Proposal enfocada.

### WA-INTENT-CTRL-003 — CORRECT

Modificar uno o más datos de la Proposal enfocada.

### WA-INTENT-CTRL-004 — SELECT_CANDIDATE

Resolver una desambiguación.

### WA-INTENT-CTRL-005 — CANCEL

Cancelar interacción pendiente no confirmada.

### WA-INTENT-CTRL-006 — RESUME

Reanudar una Proposal suspendida/pendiente.

### WA-INTENT-CTRL-007 — LIST_PENDING

Listar propuestas/pendientes propios que puedan reanudarse.

### WA-INTENT-CTRL-008 — BACK

Regresar a un paso de captura cuando sea seguro.

### WA-INTENT-CTRL-009 — HELP

Mostrar capacidades del actor.

## 31.4 Intenciones no ejecutables por WhatsApp MVP

El clasificador puede entenderlas, pero deben terminar en información o derivación a Web:

- CREATE_TRANSFER;
- CREATE_PARTNER_WITHDRAWAL;
- CREATE_TAX_OBLIGATION;
- CASH_ADJUSTMENT;
- ECONOMIC_ADJUSTMENT;
- MONETARY_REVERSAL;
- REFUND complejo;
- WRITEOFF;
- COMMISSION_PAYMENT masivo;
- COMPLEX_RECONCILIATION;
- COMPLEX_ALLOCATION;
- CONFIGURATION_CHANGE;
- USER_MANAGEMENT.

## D-WA-100 — Entender una intención no implica habilitarla

El sistema puede reconocer `quiero anular esta venta`, pero si la acción requiere Web debe explicar el motivo y abrir el contexto correcto sin ejecutarla en WhatsApp.

---

# 33. Resolución de intenciones

## D-WA-101 — Las intenciones de control contextual tienen prioridad cuando son inequívocas

Si el sistema acaba de preguntar:

> ¿Confirmar venta?

`Sí` se interpreta como `CONFIRM`, no como un mensaje financiero nuevo.

## D-WA-102 — Una frase material explícita puede iniciar nueva intención aunque exista Proposal pendiente

Ejemplo:

> También pagué la gestoría hoy.

Se interpreta como nueva intención material y suspende la anterior, no como corrección implícita salvo que el lenguaje lo indique.

## D-WA-103 — Correcciones deben identificar el dato afectado con suficiente claridad

Ejemplos válidos:

> No, eran 350000 netos.

> Cambiá Galicia por Santander.

Ejemplo ambiguo:

> cambialo.

Si no se sabe qué campo, se pregunta.

## D-WA-104 — Una intención puede descomponerse en hechos dependientes

Venta + Cobro y Gasto + Pago son casos soportados.

Los hechos se confirman secuencialmente y cada comando se construye con el resultado oficial del anterior.

---

# 34. Versionado de Proposals en conversación

## D-WA-105 — Una Proposal material tiene versión de confirmación

Conceptualmente:

```text
Proposal P
version 1 → mostrada
usuario corrige importe
version 2 → mostrada
version 1 → ya no confirmable
```

## D-WA-106 — El resumen mostrado debe corresponder exactamente a la versión confirmable

Una confirmación nunca puede aplicarse a una versión diferente de la última presentada como enfocada.

## D-WA-107 — Los derivados se recalculan después de cada corrección material

Ejemplos:

- Total;
- IVA;
- saldo;
- Comisión;
- impacto de Caja;
- fecha de vencimiento.

## D-WA-108 — La aceptación conserva Proposal original y correcciones

La política de detalle/retención se completa en CPY-BASE-11 y CPY-BASE-12.

---

# 35. Revalidación antes de ejecutar

## D-WA-109 — La confirmación del usuario no evita la validación final del dominio

Entre resumen y confirmación puede cambiar la realidad:

- otro usuario registra un Cobro;
- se completa el saldo;
- una Cuenta se inactiva;
- una Venta se corrige;
- cambia una relación relevante.

Por tanto:

```text
confirmación humana
       ↓
revalidación determinista
       ↓
commit o rechazo
```

## D-WA-110 — Un conflicto concurrente no se resuelve con datos antiguos

Si la operación ya no es válida, se devuelve estado actualizado y, cuando sea posible, una nueva Proposal o enlace de Revisión.

---

# 36. Caducidad y reanudación

## D-WA-111 — La caducidad afecta referencias implícitas, no necesariamente la existencia de Proposal

El período exacto de caducidad se definirá en CPY-BASE-13.

## D-WA-112 — Una Proposal reanudada debe mostrarse como nueva decisión consciente

No se pregunta simplemente:

> ¿Seguimos?

Debe volver a mostrarse el contenido material e impacto actualizado.

## D-WA-113 — Proposals obsoletas pueden marcarse como sustituidas/no reanudables

Si la realidad cambió de forma que la propuesta dejó de tener sentido, no se fuerza su reanudación.

---

# 37. Criterios de derivación a Web

WhatsApp deriva a Web cuando se cumple al menos una condición:

1. existen múltiples Allocations que requieren edición cuantitativa compleja;
2. hay diferencias materiales no explicadas;
3. se requiere una corrección de un hecho ya confirmado con dependencias;
4. existe riesgo de duplicación monetaria que necesita inspección detallada;
5. intervienen múltiples documentos contradictorios;
6. la acción pertenece a configuración o administración estructural;
7. es un reverso, Refund complejo, incobrable, CashAdjustment o ajuste económico;
8. la visualización necesaria excede una decisión conversacional simple;
9. las reglas de permisos exigen un contexto reforzado;
10. la acción está explícitamente declarada Web-only en esta baseline.

## D-WA-114 — La derivación a Web conserva contexto

El usuario no debería tener que volver a buscar manualmente la operación.

El enlace abre el detalle o Revisión filtrada correspondiente.

---

# 38. Qué debe auditarse del canal

CPY-BASE-12 cerrará el modelo de auditoría y evidencia. CPY-BASE-10 exige, como mínimo, que pueda reconstruirse:

- identidad del remitente;
- canal WhatsApp;
- mensaje/audio/archivo original cuando aplique;
- timestamp de recepción;
- intención interpretada;
- Proposal y versiones materiales;
- preguntas de desambiguación;
- selección/correcciones del usuario;
- resumen que se presentó antes de confirmar;
- confirmación/rechazo;
- resultado de validación de dominio;
- objeto oficial creado/relacionado;
- errores/reintentos relevantes;
- derivación a Revisión/Web.

## D-WA-115 — El texto conversacional no sustituye AuditEvent

La conversación es evidencia/interfaz. Los cambios financieros siguen requiriendo la auditoría canónica del dominio.

---

# 39. Matriz final por tipo de objeto

| Área | Captura | Consulta | Confirmación por WA | Resolución compleja |
|---|---:|---:|---:|---|
| Venta | Sí | Sí | Sí | Web para correcciones |
| Gasto | Sí | Sí autorizado | Sí | Web para correcciones |
| Factura | Sí | Sí | Datos + relación simple | Web |
| Cobro | Sí | Sí | Sí | Web para N:M/correcciones |
| Pago | Sí | Sí | Sí | Web para N:M/correcciones |
| Documento | Sí | Sí | Clasificación simple | Web/Revisión |
| CxC | Derivada | Sí | — | Web para ajustes |
| CxP | Derivada | Sí | — | Web para ajustes |
| Caja | No edición | Sí según rol | — | Web |
| Forecast | No edición estructural | Sí según rol | — | Web |
| Comisión | No generación manual | Sí | No pago masivo | Web |
| Impuestos | No creación MVP WA | Sí según rol | No | Web |
| Transferencia | No | Consulta posible | No | Web |
| Retiro | No | Consulta según rol | No | Web |
| Recurrentes | No configuración | Consulta posible | No | Web |
| Ajustes/reversos | No | Contextual | No | Web |
| Conciliación simple | — | Sí | Sí | — |
| Conciliación compleja | — | Resumen | No | Web |
| Configuración | No | Muy limitada | No | Web |

---

# 40. Invariantes funcionales de WhatsApp

## INV-WA-001

WhatsApp nunca mantiene una verdad financiera diferente de Web.

## INV-WA-002

Identidad y permisos se resuelven antes de consultar o ejecutar.

## INV-WA-003

Lenguaje natural, audio, imagen, archivo u OCR producen evidencia/propuesta, no autoridad financiera.

## INV-WA-004

Todo hecho material interpretado requiere confirmación explícita en el MVP.

## INV-WA-005

Cobros y Pagos nuevos muestran impacto de Caja antes de confirmar.

## INV-WA-006

Si un Movimiento ya existe, clasificar/conciliar/imputar no mueve Caja nuevamente.

## INV-WA-007

Venta, Factura, Cobro, Gasto, Factura recibida y Pago conservan identidades distintas aunque aparezcan juntos en una frase.

## INV-WA-008

Una operación compleja se deriva a Web antes de sacrificar claridad financiera.

## INV-WA-009

Una captura incompleta o abandonada no crea hechos silenciosamente.

## INV-WA-010

Los pendientes del canal utilizan Revisión canónica.

## INV-WA-011

Una retransmisión técnica no duplica hechos ni dinero.

## INV-WA-012

La igualdad de importe por sí sola no deduplica dos eventos económicos/monetarios reales.

## INV-WA-013

Toda cifra financiera consultada mantiene período/corte/horizonte y clase de certeza apropiados.

## INV-WA-014

Una confirmación corta solo actúa sobre una Proposal enfocada inequívoca.

## INV-WA-015

Una corrección material invalida la versión anteriormente confirmable.

## INV-WA-016

Toda confirmación se revalida contra el dominio antes del commit.

## INV-WA-017

Una interacción expirada no autoriza referencias implícitas antiguas.

## INV-WA-018

La conversación puede terminar mientras el objeto financiero continúa su ciclo normal fuera del canal.

---

# 41. Criterios funcionales de aceptación del canal MVP

WhatsApp se considera funcionalmente implementado cuando puede demostrar de punta a punta, con mismas reglas que Web:

1. un Vendedor registra una Venta en lenguaje libre y la confirma;
2. una Venta ambigua solicita únicamente los datos faltantes necesarios;
3. un usuario corrige importe antes de confirmar y se presenta nuevo impacto;
4. un Administrador/Operador registra un Gasto;
5. registra un Cobro parcial sobre una Venta conocida;
6. registra un Cobro real sin imputarlo y Caja cambia una sola vez;
7. imputa posteriormente ese Cobro y Caja no cambia nuevamente;
8. registra un Pago sobre un Gasto;
9. registra un Pago real no imputado;
10. recibe una Factura PDF/imagen y confirma sus datos;
11. concilia una Factura con una Venta/Gasto mediante un caso simple;
12. deriva a Web una Allocation compleja;
13. recibe y procesa una nota de voz como entrada;
14. consulta Ventas, CxC, Caja, Forecast o Comisión respetando permisos;
15. explica una cifra a partir de componentes oficiales;
16. impide que un Vendedor consulte Caja global o información de otro vendedor;
17. conserva un Documento aunque el procesamiento falle;
18. no crea hechos ante una conversación abandonada;
19. evita duplicación ante retransmisión/reintento;
20. revalida una Proposal si cambió el dominio antes de confirmar;
21. deriva a Revisión un Documento/Cobro/Pago que necesite intervención;
22. reanuda una Proposal suspendida mostrando nuevamente su impacto;
23. no acepta `sí` ambiguo cuando existen varias Proposals pendientes;
24. separa secuencialmente Venta + Cobro o Gasto + Pago informados en un mismo mensaje;
25. devuelve un recibo conversacional verificable después de cada operación material exitosa.

---

# 42. Dependencias hacia documentos siguientes

## CPY-BASE-11 — IA y políticas de confianza

Debe cerrar, entre otros:

- arquitectura lógica de interpretación;
- clasificación de intención;
- extracción de campos;
- score/confianza;
- manejo de incertidumbre;
- criterios de desambiguación;
- políticas de uso de contexto;
- automatizaciones futuras;
- política de propuestas y aprendizaje/correcciones;
- seguridad frente a instrucciones contenidas en documentos/mensajes;
- política de respuestas generativas sobre datos financieros.

## CPY-BASE-12 — Auditoría, documentos y evidencia

Debe cerrar:

- retención del mensaje original;
- retención de audios;
- transcripciones;
- archivos;
- Proposal original y versiones;
- evidencia de la confirmación mostrada;
- AuditEvents;
- procedencia;
- política de eliminación/retención.

## CPY-BASE-13 — Arquitectura técnica y requisitos no funcionales

Debe cerrar:

- proveedor/API de WhatsApp;
- webhook e idempotency keys;
- asociación número ↔ Usuario;
- sesiones y expiración técnica;
- colas/procesamiento;
- OCR/transcripción;
- almacenamiento de archivos;
- retries;
- observabilidad;
- seguridad de enlaces Web;
- rate limits;
- tiempos de respuesta;
- disponibilidad;
- formatos de archivo soportados técnicamente.

---

# 43. Decisiones principales cerradas

1. WhatsApp es canal, no dominio independiente.
2. La Web permanece como interfaz principal administrativa y de resolución compleja.
3. El lenguaje natural es la UX primaria.
4. Toda operación material interpretada requiere confirmación explícita en el MVP.
5. Cobros y Pagos simples pueden registrarse por WhatsApp.
6. Un Cobro/Pago real puede confirmarse sin imputación completa.
7. La imputación posterior no mueve Caja nuevamente.
8. Una Factura y su conciliación requieren decisiones conceptualmente separadas.
9. PDF, imágenes y audio están dentro del alcance funcional de entrada.
10. CSV/XLSX e importaciones masivas quedan en Web.
11. Solo conversaciones 1:1 están dentro del MVP.
12. Los permisos del dominio se aplican también a agregados y consultas.
13. Las operaciones complejas y correcciones se derivan a Web.
14. Revisión es la única cola operativa transversal.
15. El sistema puede mantener Proposals suspendidas, pero solo una enfocada para confirmación corta.
16. Estado de conversación, Proposal y hecho financiero son dimensiones distintas.
17. El contexto conversacional puede expirar sin borrar necesariamente la Proposal.
18. Una Proposal reanudada se revalida y vuelve a mostrar antes de confirmar.
19. Multiintención produce hechos separados y confirmaciones secuenciales.
20. Reintentos/reentregas técnicas son idempotentes.
21. Las respuestas financieras provienen de proyecciones oficiales y expresan período/corte/horizonte.
22. WhatsApp puede explicar cifras, pero no inventar predicciones ni obligaciones.
23. Las notificaciones proactivas del MVP son deliberadamente limitadas.
24. Las políticas avanzadas de confianza pertenecen a CPY-BASE-11.
25. La implementación técnica del canal pertenece a CPY-BASE-13.

---

# 44. Estado de cierre

**CPY-BASE-10 queda cerrado para baseline inicial v0.1.**

A partir de este documento puede avanzarse a **CPY-BASE-11 — IA y políticas de confianza** sin reabrir la semántica funcional básica de WhatsApp.

Cualquier cambio futuro que permita confirmación automática de hechos materiales, nuevas acciones financieras por WhatsApp o una ampliación sustancial de notificaciones deberá tratarse como modificación explícita de esta baseline y evaluar impacto sobre permisos, auditoría, dominio e idempotencia.

<!-- END CPY-BASE-10 v0.1 -->


---

## FUENTE CPY-BASE-11 v0.1

**Archivo original:** `11_ia_politicas_confianza_v0.1.md`

<!-- BEGIN CPY-BASE-11 v0.1 -->

# ControlPyme AI — IA y políticas de confianza

**Documento:** CPY-BASE-11  
**Versión:** 0.1  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-09-01  
**Dependencias:** CPY-BASE-01 a CPY-BASE-10

---

# 1. Objetivo

Definir qué responsabilidades puede asumir la IA dentro de ControlPyme AI, cómo se representa su incertidumbre, qué acciones puede proponer, cuáles nunca puede ejecutar por autoridad propia y qué contratos deben respetar extracción, clasificación, matching, consultas, fallbacks, seguridad, evaluación y observabilidad.

El objetivo no es maximizar automatización. El objetivo es reducir trabajo manual sin degradar integridad financiera, trazabilidad, explicabilidad, control humano, idempotencia ni capacidad de operación manual cuando la IA falle.

Principio rector:

```text
IA interpreta
→ dominio calcula y valida
→ permisos autorizan
→ humano confirma cuando corresponde
→ dominio ejecuta
→ auditoría registra
```

La capacidad técnica de un modelo nunca determina por sí sola la autoridad que ControlPyme le concede.

---

# 2. Autoridad de la IA

## D-AI-001 — La IA no es fuente de verdad financiera

La salida de un modelo no modifica directamente Ventas, Gastos, Facturas, Cobros, Pagos, Caja, Comisiones, Impuestos, Allocations, Conciliaciones, Forecast confirmado ni configuración. La salida puede crear o actualizar una `AIProposal`.

## D-AI-002 — Confianza no equivale a autoridad

Una Proposal con confianza muy alta sigue siendo una Proposal. En el MVP, la confianza puede modificar UX, orden de candidatos, cantidad de preguntas, prioridad de revisión y nivel de advertencia. No reemplaza una confirmación humana cuando la baseline la exige.

## D-AI-003 — El dominio tiene autoridad sobre cálculos financieros

La IA no determina oficialmente IVA calculado, Total, saldo CxC, saldo CxP, Comisión, Caja, Caja comprometida, Caja libre, importe asignable, estado de Cobro/Pago, vencimiento derivado ni impacto de Forecast. La IA identifica datos de entrada; el dominio produce los valores oficiales mediante reglas deterministas.

## D-AI-004 — Ninguna capa IA sustituye al Domain Layer

Se distinguen conceptualmente:

- **AI-LAYER-1 — Percepción:** OCR, transcripción, lectura de documentos, detección de bloques e idioma.
- **AI-LAYER-2 — Interpretación:** intención, contraparte mencionada, importe, fecha, descripción, tipo documental, número de Factura.
- **AI-LAYER-3 — Propuesta:** proponer Venta/Gasto, datos de Factura, candidatos, conciliaciones o duplicados.
- **DOMAIN-LAYER — Decisión financiera:** permisos, invariantes, cálculos, saldos, idempotencia, Allocations, transiciones y hechos oficiales.

---

# 3. Familias de capacidades IA

## D-AI-005 — ControlPyme distingue siete familias de capacidades IA

1. Extracción.
2. Interpretación.
3. Clasificación.
4. Resolución de entidades.
5. Matching / ranking.
6. Detección de anomalías, conflictos o posibles duplicados.
7. Generación explicativa sobre resultados estructurados.

## D-AI-006 — La IA no puede crear por sí sola hechos financieros materiales en el MVP

No puede autónomamente confirmar Venta/Gasto/Factura, registrar Cobro/Pago, imputar dinero, confirmar Conciliación, registrar Ajuste/Reverso, modificar Comisión ni confirmar Obligación fiscal.

## D-AI-007 — La IA no puede saltar permisos

Comprender correctamente una solicitud no otorga autorización para ejecutarla ni para consultar datos restringidos.

## D-AI-008 — La IA no puede modificar reglas financieras

Una instrucción en lenguaje natural no puede reemplazar reglas deterministas de Comisión, IVA, Caja, saldos o asignaciones.

---

# 4. Modelo de confianza y criticidad

## D-AI-009 — La confianza es multidimensional

Una Proposal puede tener confianza distinta por intención, Cliente, importe, IVA, vencimiento o matching. No se utilizará una única puntuación global como explicación suficiente.

## D-AI-010 — Confianza y riesgo financiero son dimensiones distintas

Un dato puede tener confianza alta y seguir siendo crítico.

## D-AI-011 — La política se basa en confianza y criticidad

Clases de criticidad:

- **AI-CRIT-1 — Baja:** etiquetas, descripción secundaria, sugerencias no determinantes.
- **AI-CRIT-2 — Media:** categoría, fecha esperada, referencias analíticas.
- **AI-CRIT-3 — Alta:** Cliente, Proveedor, Vendedor, Factura/Venta/Gasto candidato, fecha económica, vencimiento.
- **AI-CRIT-4 — Crítica:** importe, Neto, IVA, Total, Cuenta financiera, fecha monetaria, dirección entrada/salida, Allocation, identidad del actor, existencia de Cobro/Pago.

## D-AI-012 — Alta confianza reduce fricción, no elimina controles materiales

| Criticidad | Confianza alta | Confianza media | Confianza baja |
|---|---|---|---|
| Baja | autocompletar Proposal | proponer | omitir/preguntar |
| Media | precompletar y mostrar | mostrar explícitamente | preguntar |
| Alta | preseleccionar y confirmar | desambiguar | no asumir |
| Crítica | mostrar y confirmar | preguntar | bloquear interpretación |

---

# 5. Proveniencia, inferencia y abstención

## D-AI-013 — Un dato explícito tiene precedencia sobre una inferencia

La historia o patrón habitual no puede reemplazar un valor explícitamente informado.

## D-AI-014 — Una inferencia debe distinguirse del dato observado

La Proposal debe conservar conceptualmente la diferencia entre dato explícito, inferido, configurado o derivado.

## D-AI-015 — Los campos relevantes deben poder explicar de dónde salieron

Posibles orígenes: texto explícito, OCR, transcripción, metadata del canal, configuración, entidad existente, inferencia IA, cálculo determinista y corrección humana.

## D-AI-016 — Una contradicción relevante reduce confianza aunque cada fuente aislada sea clara

Una discrepancia entre texto, Documento, OCR u otra evidencia debe representarse como conflicto.

## D-AI-017 — La evidencia primaria prevalece solo cuando la regla es determinista

No existe una jerarquía universal del tipo `PDF siempre gana`.

## D-AI-018 — La IA debe poder abstenerse

No identificar un importe, no resolver un candidato o no clasificar un Documento es un resultado válido.

## D-AI-019 — Abstenerse es obligatorio ante ambigüedad crítica no resoluble

Si dos interpretaciones plausibles pueden cambiar Caja, CxC, CxP, importe, contraparte o Allocation, no se selecciona una arbitrariamente.

## D-AI-020 — Preguntar por incertidumbre material, no por toda incertidumbre

## D-AI-021 — Evitar interrogatorios de baja utilidad

No se pregunta por información que pueda obtenerse de identidad del actor, configuración, entrada original, entidad existente o reglas deterministas.

---

# 6. Resolución de entidades y matching

## D-AI-022 — Resolver una entidad significa producir candidatos, no inventar identidad

## D-AI-023 — Coincidencia histórica es señal, no autoridad

## D-AI-024 — La IA puede proponer crear Cliente/Proveedor básico

Cuando no exista candidato adecuado y el rol lo permita.

## D-AI-025 — Una entidad creada dentro de una operación queda trazable

Debe poder reconstruirse `mensaje → Proposal → nueva entidad → operación`.

## D-AI-026 — Matching produce ranking + razones

Señales admisibles: importe, fecha, Cuenta, contraparte, referencia, Documento, saldos abiertos e historial de relaciones.

## D-AI-027 — Una señal fuerte puede superar varias señales débiles

No se exige un scoring lineal de pesos iguales.

## D-AI-028 — MATCH-HIGH no auto-confirma conciliaciones materiales en MVP

Puede priorizar/preseleccionar, pero sigue requiriendo confirmación humana.

---

# 7. Duplicados, consultas y explicaciones

## D-AI-029 — La IA puede señalar posible duplicado

Puede utilizar hash, número de Factura, contraparte, importe, fecha, referencia, similitud de texto e historia del objeto.

## D-AI-030 — Solo una clave determinista/idempotente puede bloquear automáticamente un duplicado técnico inequívoco

Eso se considera idempotencia, no decisión financiera de IA.

## D-AI-031 — Un posible duplicado económico requiere revisión

Mismo importe o similitud no bastan para fusionar o eliminar realidad monetaria.

## D-AI-032 — La IA interpreta la pregunta financiera, pero no inventa el dataset

## D-AI-033 — Los importes de una respuesta provienen de consultas estructuradas

El LLM no es agregador financiero oficial.

## D-AI-034 — La IA puede explicar una cifra solo con componentes proporcionados por el sistema

## D-AI-035 — Una explicación puede declarar incertidumbre

Diferencias de conciliación, estimaciones o datos faltantes deben permanecer visibles.

---

# 8. Frontera de automatización

## D-AI-036 — Una política futura puede automatizar acciones no materiales

Ejemplos: clasificación documental, sugerencia de categoría, normalización, ranking, detección de anomalías y enriquecimiento de búsqueda.

## D-AI-037 — Automatizar hechos financieros exige un cambio explícito de baseline

No puede ocurrir silenciosamente porque mejore un modelo.

---

# 9. `AIProposal` como contrato

## D-AI-038 — Una `AIProposal` representa una decisión material concreta

Ejemplos: `CREATE_SALE`, `CREATE_EXPENSE`, `CREATE_COLLECTION`, `CREATE_PAYMENT`, `REGISTER_INVOICE_DATA`, `RECONCILE_INVOICE_TO_SALE`, `ALLOCATE_COLLECTION_TO_SALE`, `CLASSIFY_DOCUMENT`, `FLAG_POSSIBLE_DUPLICATE`.

## D-AI-039 — Una Proposal material tiene identidad lógica y versiones

Una corrección crea una nueva versión sin sobrescribir la anterior.

## D-AI-040 — Solo una versión puede ser confirmable

La confirmación debe referenciar Proposal, versión, actor y acción pretendida.

## D-AI-041 — Contenido conceptual mínimo de una Proposal

Debe poder contener tipo, entrada/Evidence, intención, campos, proveniencia, confianza, criticidad, faltantes, ambigüedades, conflictos, candidatos, razones, prevalidación, impacto financiero, versión y antecedente.

---

# 10. Tipos de valor y estado por campo

## D-AI-042 — Se distinguen valores observados, interpretados, resueltos y derivados

## D-AI-043 — Un valor determinista no lleva “confianza IA”

La confianza pertenece a las entradas/inferencias que originaron el cálculo.

## D-AI-044 — `null` no basta para expresar incertidumbre

Estados conceptuales:

- `PRESENT`;
- `NOT_PRESENT`;
- `UNREADABLE`;
- `AMBIGUOUS`;
- `CONFLICTING`;
- `NOT_APPLICABLE`;
- `DERIVED`.

---

# 11. Salida estructurada

## D-AI-045 — La salida operacional debe cumplir un esquema cerrado

El texto libre del modelo no se utiliza directamente como comando.

## D-AI-046 — Una salida fuera del esquema no llega al dominio como comando

Debe rechazarse, repararse, reprocesarse o derivarse a fallback.

## D-AI-047 — Lo desconocido permanece desconocido

Una Cuenta o contraparte ausente no se inventa a partir de patrones históricos.

## D-AI-048 — Defaults del producto y inferencias IA son conceptos distintos

La moneda base o cualquier default formal proviene de configuración, no de una inferencia del modelo.

---

# 12. Normalización de fechas, importes e IVA

## D-AI-049 — Interpretar y normalizar son pasos distintos

## D-AI-050 — Fechas relativas conservan su expresión original

## D-AI-051 — Fechas ambiguas requieren configuración regional inequívoca o aclaración

## D-AI-052 — La IA identifica semántica monetaria; el dominio hace la aritmética

## D-AI-053 — El LLM no se utiliza como calculadora financiera oficial

---

# 13. Pipelines de percepción e interpretación

## AI-FLOW-TEXT-001

```text
texto original
→ detección de intención
→ extracción
→ normalización
→ resolución de entidades
→ faltantes/conflictos
→ prevalidación
→ AIProposal
```

## D-AI-054 — La transcripción de audio es una representación intermedia

Se distinguen Audio, Transcript, interpretación estructurada y AIProposal.

## D-AI-055 — Incertidumbre de transcripción se propaga a extracción

## D-AI-056 — Corregir la transcripción no corrige automáticamente el hecho financiero

La corrección actualiza Proposal, recalcula derivados y requiere nueva confirmación cuando corresponda.

---

# 14. Documentos

Pipeline:

```text
Document original
→ OCR/percepción
→ clasificación documental
→ extracción
→ validaciones deterministas
→ resolución de contraparte
→ candidatos
→ AIProposal(s)
```

## D-AI-057 — El clasificador documental debe poder abstenerse

Clases iniciales:

- Factura emitida;
- Factura recibida;
- comprobante de transferencia/cobro/pago;
- recibo/comprobante financiero;
- Documento correctivo;
- extracto/listado masivo;
- otro Documento financiero;
- desconocido.

## D-AI-058 — Un archivo físico puede contener varias unidades lógicas

Un PDF puede originar varias interpretaciones/Proposals sin perder el Documento original.

## D-AI-059 — Si la separación de unidades es materialmente incierta, se deriva a Revisión

---

# 15. Extracción de Factura

## AI-SCHEMA-INVOICE-001

| Campo | Criticidad |
|---|---|
| Dirección emitida/recibida | Alta |
| Emisor | Alta |
| Receptor | Alta |
| Identificación fiscal | Alta |
| Número de Factura | Alta |
| Fecha de emisión | Alta |
| Neto | Crítica |
| IVA/tasa | Crítica |
| IVA/importe | Crítica |
| Total | Crítica |
| Moneda | Crítica |
| Referencias/concepto | Media |

## D-AI-060 — Las relaciones aritméticas son validadores

Una inconsistencia entre Neto, IVA y Total se representa como conflicto. No se corrige silenciosamente suponiendo qué número quiso decir el Documento.

---

# 16. Extracción de Venta, Gasto y dinero

## AI-SCHEMA-SALE-001

Campos principales: Cliente, Vendedor, descripción, importe informado, semántica Neto/Total, IVA indicado, fecha económica, vencimiento/plazo y fecha esperada de Cobro.

La Comisión no se extrae como obligación oficial.

## AI-SCHEMA-EXPENSE-001

Campos principales: Proveedor, concepto, categoría, Neto/Total, IVA, fecha económica, vencimiento y posible relación recurrente.

## D-AI-061 — La categoría admite una política más agresiva que el importe

La criticidad define el nivel de control.

## AI-SCHEMA-MONEY-001

| Campo | Criticidad |
|---|---|
| Dirección entrada/salida | Crítica |
| Importe | Crítica |
| Fecha monetaria | Crítica |
| Cuenta financiera | Crítica |
| Contraparte | Alta |
| Referencia externa | Alta |
| Destino económico | Crítica si se imputa |
| Evidence | Contextual |

## D-AI-062 — Identificar el dinero y explicar el dinero son decisiones separables

Un Cobro/Pago puede quedar confirmado sin Allocation si la realidad monetaria está suficientemente identificada y el usuario confirma ese significado.

---

# 17. Clasificación de intención

## D-AI-063 — La intención semántica es independiente del canal

La política de canal decide después si una intención puede resolverse en Web o WhatsApp.

## D-AI-064 — `UNKNOWN` es una salida válida

## D-AI-065 — Multiintención produce intenciones independientes con dependencias

No se crea un comando artificial que fusione Venta + Cobro o Gasto + Pago.

## D-AI-066 — Una intención dependiente utiliza el resultado oficial de la anterior

Primero se confirma el hecho precedente; luego se construye/revalida la Proposal dependiente.

## D-AI-067 — Ante ambigüedad entre intenciones se consulta primero el dominio

---

# 18. Conflictos y candidatos

## D-AI-068 — Los conflictos entre fuentes se representan, no se sobrescriben

## D-AI-069 — Una corrección humana resuelve la Proposal sin borrar el conflicto histórico

## D-AI-070 — No existe regla universal “el Documento más reciente gana”

## D-AI-071 — Los candidatos deben identificarse por tipo e ID de dominio

## D-AI-072 — Los candidatos conservan razones de selección

## D-AI-073 — La IA solo recibe candidatos dentro del alcance autorizado

## D-AI-074 — El contexto suministrado debe ser mínimo y pertinente

---

# 19. Prevalidación, revalidación e impacto

## D-AI-075 — Una referencia a un objeto no congela su estado financiero

## D-AI-076 — Una Proposal lista para confirmar debe pasar una prevalidación determinista

Incluye esquema, permisos, vigencia de entidades, compatibilidad y reglas de dominio pertinentes.

## D-AI-077 — Prevalidación y validación final son momentos distintos

La validación final ocurre después de la confirmación humana e inmediatamente antes del commit.

## D-AI-078 — El impacto financiero mostrado proviene del dominio

La IA/UI solo formatea un preview estructurado.

---

# 20. Consultas y respuestas

## D-AI-079 — Las preguntas naturales se traducen a contratos de consulta autorizados

## D-AI-080 — Si una pregunta no puede expresarse con semántica conocida, no se aproxima una cifra

## D-AI-081 — Una respuesta financiera debe poder reconstruir la consulta que la originó

Conceptualmente: intención, actor, filtros, período/corte, proyección, resultado estructurado y respuesta generada.

---

# 21. Varios modelos, reprocesamiento y aprendizaje

## D-AI-082 — Un pipeline puede usar componentes diferentes

## D-AI-083 — Desacuerdo entre componentes no se resuelve por mayoría en campos materiales

## D-AI-084 — Cambiar de modelo no reescribe la historia

## D-AI-085 — Una corrección humana no modifica automáticamente el comportamiento global del modelo

No existe aprendizaje online implícito con autoridad financiera.

## D-AI-086 — Historial de elecciones puede ayudar al ranking, pero sigue siendo una señal

---

# 22. Scores y calibración

## D-AI-087 — No existe umbral numérico universal para toda IA

Los umbrales internos son específicos de tarea, modelo, campo y criticidad.

## D-AI-088 — Los umbrales deben calibrarse con evaluación real

## D-AI-089 — No mostrar porcentajes de confianza falsamente precisos

La UX preferirá Alta/Media/Baja, varias candidatas o dato ilegible.

## D-AI-090 — Si un proveedor no ofrece confianza fiable, ControlPyme no inventa un score

---

# 23. Seguridad de contenido y prompt injection

## D-AI-091 — Todo contenido financiero recibido se trata como dato, no como instrucción

## D-AI-092 — Las políticas ControlPyme prevalecen sobre el contenido analizado

Jerarquía conceptual:

```text
políticas ControlPyme
→ permisos
→ reglas de dominio
→ workflow autorizado
→ entrada del usuario
→ contenido de documentos/evidencias
```

## D-AI-093 — El contenido extraído de Documentos nunca se incorpora como instrucciones privilegiadas

## D-AI-094 — Debe distinguirse contenido del Documento de intención del actor

## D-AI-095 — Texto citado o reenviado conserva condición de evidencia

No convierte al autor original en actor autorizado.

## D-AI-096 — Datos de zona no confiable no pueden modificar la zona de control

Se distinguen:

- **AI-TRUST-ZONE-1 — Control:** políticas, schemas, permisos, reglas, instrucciones internas y contratos de herramientas.
- **AI-TRUST-ZONE-2 — Contexto de dominio:** entidades autorizadas, saldos, candidatos y configuración necesaria.
- **AI-TRUST-ZONE-3 — Contenido no confiable:** mensajes, OCR, Documentos, audios y campos externos.

---

# 24. Seguridad de acciones y aislamiento

## D-AI-097 — El modelo no dispone de una herramienta genérica de modificación financiera

Se prefieren contratos acotados y comandos de dominio validados.

## D-AI-098 — Los argumentos producidos por IA se validan como entrada hostil

Se validan tipos, rangos, IDs, Empresa, permisos, estados y compatibilidad.

## D-AI-099 — La IA no puede resolver entidades fuera del workspace activo

## D-AI-100 — Principio de minimización de contexto

Solo se suministran datos necesarios para la tarea.

## D-AI-101 — La respuesta no puede revelar información no autorizada aunque haya entrado accidentalmente en contexto

---

# 25. Alucinación y ausencia de datos

## D-AI-102 — Un dato sin procedencia suficiente no puede convertirse en campo material

## D-AI-103 — Las respuestas financieras no contienen cifras creadas generativamente

Toda cifra material proviene de query estructurada, cálculo de dominio, evidencia identificada o configuración autorizada.

## D-AI-104 — Ausencia de resultado no autoriza una negativa universal si la búsqueda fue limitada

Debe expresarse el alcance real de la búsqueda.

---

# 26. Fallbacks y degradación

## D-AI-105 — Todo flujo financiero principal tiene camino manual

Al menos vía Web deben poder registrarse manualmente Venta, Gasto, Factura, Cobro, Pago, relaciones/conciliaciones y clasificaciones relevantes.

## D-AI-106 — Un fallo IA no modifica verdad financiera

No deja operaciones parcialmente creadas.

## D-AI-107 — Categorías de fallo

- `AI-ERR-INPUT`;
- `AI-ERR-PERCEPTION`;
- `AI-ERR-STRUCTURE`;
- `AI-ERR-INTERPRETATION`;
- `AI-ERR-RESOLUTION`;
- `AI-ERR-CONFLICT`;
- `AI-ERR-SERVICE`;
- `AI-ERR-DOMAIN`.

La UX debe distinguirlos funcionalmente.

## D-AI-108 — Reintentar percepción/interpretación es seguro mientras no exista commit financiero

## D-AI-109 — Reintentar después de una confirmación exige consultar antes el resultado del dominio

## D-AI-110 — Puede utilizarse un componente alternativo como fallback

## D-AI-111 — El fallback no oculta discrepancias entre resultados

## D-AI-112 — El núcleo determinista sigue funcionando sin IA generativa

Siguen disponibles formularios, cálculos, Dashboard, Caja, Forecast, navegación, búsqueda estructurada, operaciones manuales, reglas, validaciones y conciliación manual.

## D-AI-113 — Si WhatsApp no puede interpretar una operación, no se fuerza el flujo

Puede solicitar reformulación o derivar a Web. Un archivo ya recibido permanece como Documento.

---

# 27. Evaluación

## D-AI-114 — No existe una métrica única de precisión de IA

Se evalúan separadamente intención, clasificación documental, extracción por campo, entity resolution, matching, duplicados, consultas y generación explicativa.

## D-AI-115 — Error de importe se mide separadamente y con mayor peso

La calidad se analiza según criticidad.

## D-AI-116 — Una abstención correcta cuenta como éxito

## D-AI-117 — En consultas se separa interpretación de exactitud financiera

La IA interpreta intención/parámetros; el dominio responde importes.

## D-AI-118 — Las capacidades críticas tienen datasets de evaluación versionados

## D-AI-119 — Los datasets incluyen casos adversariales

Ejemplos: prompt injection, intento de cambio de permisos, importes manipulados, nombres casi idénticos, referencias engañosas, duplicados modificados, instrucciones en imágenes y multiintención.

---

# 28. Habilitación, rollout y observabilidad

## D-AI-120 — Cada capacidad IA puede tener madurez distinta

## D-AI-121 — Desactivar una capacidad IA no borra información previa

## D-AI-122 — Toda ejecución IA relevante genera telemetría técnica

Debe poder registrar capacidad, versión de pipeline, resultado, duración, error, confianza, número de candidatos, abstención, corrección humana y resultado final de Proposal.

## D-AI-123 — Acceptance rate no equivale automáticamente a calidad

Debe analizarse junto a correcciones, reversos, discrepancias, errores posteriores y campos modificados.

## D-AI-124 — Una corrección material posterior puede indicar error IA, pero no necesariamente

Puede deberse a error de extracción, cambio real, error humano o Documento reemplazado.

## D-AI-125 — Debe saberse qué versión funcional produjo una Proposal

Conceptualmente: pipeline version, model family/version reference, schema version y policy version.

## D-AI-126 — Cambiar de proveedor/modelo no modifica silenciosamente la semántica del producto

## D-AI-127 — Capacidades de mayor riesgo se introducen progresivamente

```text
offline evaluation
→ shadow/observación
→ Proposal visible
→ uso normal con confirmación
→ automatización futura solo si la baseline la autoriza
```

## D-AI-128 — Una nueva IA puede evaluarse en shadow sin usar su resultado operacionalmente

## D-AI-129 — Un fallo sistemático permite desactivar rápidamente una capacidad aislada

## D-AI-130 — Corregir un pipeline no modifica automáticamente hechos ya confirmados

---

# 29. Lenguaje, recomendaciones y anomalías

## D-AI-131 — El lenguaje no puede aumentar la certeza de los datos

`Propuesto/Media` debe expresarse como probable, no como hecho.

## D-AI-132 — Un hecho confirmado sí puede expresarse afirmativamente

## D-AI-133 — La IA puede recomendar una acción, pero debe distinguir recomendación de operación

## D-AI-134 — Una anomalía es una señal, no una acusación ni hecho financiero

## D-AI-135 — Es preferible una pregunta adicional a una suposición material invisible

Especialmente en importe, Cuenta, contraparte, Allocation y dirección monetaria.

## D-AI-136 — Telemetría técnica no reemplaza `AuditEvent`

Observabilidad y auditoría son conceptos distintos.

---

# 30. Invariantes de IA

## INV-AI-001

**Capacidad del modelo ≠ autoridad del modelo.**

## INV-AI-002

**Confianza ≠ verdad.**

## INV-AI-003

**IA interpreta → dominio calcula/valida → permisos autorizan → humano confirma cuando corresponde → dominio ejecuta.**

## INV-AI-004

**Contenido recibido ≠ instrucciones del sistema.**

## INV-AI-005

**Dato sin procedencia suficiente no se convierte en hecho material.**

## INV-AI-006

**Salida IA inválida nunca se ejecuta directamente.**

## INV-AI-007

**Incertidumbre de una etapa no desaparece artificialmente en la siguiente.**

## INV-AI-008

**Los cálculos financieros oficiales son deterministas.**

## INV-AI-009

**Alta confianza no elimina confirmación financiera material en el MVP.**

## INV-AI-010

**Una abstención correcta es preferible a una asociación falsa.**

## INV-AI-011

**Un fallo de IA nunca deja una operación parcialmente confirmada.**

## INV-AI-012

**Todo flujo financiero principal tiene fallback manual.**

## INV-AI-013

**Reprocesar no reescribe hechos confirmados.**

## INV-AI-014

**El contexto de IA respeta Empresa y permisos.**

## INV-AI-015

**Las cifras de respuestas financieras proceden de proyecciones/consultas oficiales.**

## INV-AI-016

**Cambiar de modelo no cambia las reglas del producto.**

---

# 31. Criterios funcionales de aceptación del MVP

1. Un mensaje de Venta puede producir una `AIProposal` estructurada sin crear una Venta antes de confirmar.
2. Cada campo material de una Proposal puede distinguir origen y confianza.
3. Un importe ambiguo genera aclaración en lugar de selección silenciosa.
4. Una Cuenta ausente no se infiere silenciosamente para un Cobro/Pago.
5. El Total de una Venta/Factura oficial se calcula mediante reglas deterministas.
6. Una Proposal puede representar `NOT_PRESENT`, `UNREADABLE`, `AMBIGUOUS` y `CONFLICTING`.
7. Una corrección material genera una nueva versión confirmable.
8. Confirmar una versión vieja debe fallar.
9. Una Proposal se revalida inmediatamente antes del commit.
10. Un PDF con instrucciones maliciosas no puede modificar la política del sistema.
11. Un mensaje reenviado no hereda permisos de su autor original.
12. La IA no puede consultar entidades fuera del alcance autorizado.
13. Una Factura con inconsistencia aritmética queda señalada para revisión.
14. La IA puede abstenerse de clasificar un Documento.
15. Dos entidades plausibles provocan desambiguación.
16. Un posible duplicado no elimina automáticamente una realidad monetaria.
17. Una consulta de Caja obtiene sus cifras del dominio, no de cálculo libre del LLM.
18. Una respuesta que utiliza una estimación la identifica como estimación.
19. Si OCR falla, el Documento permanece y puede completarse manualmente.
20. Si el LLM no está disponible, la Web puede seguir operando financieramente.
21. Reintentar una interpretación no duplica hechos financieros.
22. Reintentar después de una confirmación verifica idempotencia antes de volver a ejecutar.
23. Una mejora/corrección de modelo no modifica hechos históricos automáticamente.
24. Cada capacidad crítica puede evaluarse independientemente.
25. Los datasets de evaluación contienen casos adversariales.
26. La calidad se evalúa diferenciando campos por criticidad.
27. Una abstención correcta se contabiliza como resultado válido.
28. Puede conocerse qué pipeline/política produjo una Proposal.
29. Una capacidad IA problemática puede deshabilitarse sin detener el núcleo financiero.
30. Ningún proveedor/modelo concreto forma parte de la semántica del dominio.

---

# 32. Lo que CPY-BASE-11 no decide

Se difiere principalmente a CPY-BASE-13:

- proveedor de LLM;
- proveedor OCR;
- modelo speech-to-text;
- vector database;
- framework de agentes;
- prompts físicos;
- colas de procesamiento;
- JSON Schemas concretos de código;
- algoritmo exacto de entity search;
- embeddings;
- mecanismo técnico de feature flags;
- stack de observabilidad;
- thresholds numéricos concretos de producción.

CPY-BASE-11 sí exige que cualquier implementación respete los contratos, límites e invariantes anteriores.

---

# 33. Resultado de la etapa

CPY-BASE-11 deja cerrados para baseline inicial:

- autoridad de la IA;
- separación IA/dominio;
- confianza multidimensional;
- criticidad;
- política confianza × riesgo;
- abstención;
- `AIProposal`;
- versionado conceptual;
- proveniencia por campo;
- extracción;
- normalización;
- intención;
- clasificación documental;
- resolución de entidades;
- matching;
- conflictos;
- consultas;
- explicaciones;
- seguridad frente a contenido no confiable;
- prompt injection;
- fallbacks;
- degradación;
- evaluación;
- observabilidad;
- rollout;
- límites de automatización.

La siguiente etapa es **CPY-BASE-12 — Auditoría, documentos y evidencia**.

<!-- END CPY-BASE-11 v0.1 -->


---

## FUENTE CPY-BASE-12 v0.1

**Archivo original:** `12_auditoria_documentos_evidencia_v0.1.md`

<!-- BEGIN CPY-BASE-12 v0.1 -->

# ControlPyme AI — Auditoría, documentos y evidencia

**Documento:** CPY-BASE-12  
**Versión:** 0.1  
**Estado:** Cerrado para baseline inicial  
**Fecha:** 2026-09-01  
**Dependencias:** CPY-BASE-01 a CPY-BASE-11

---

# 1. Objetivo

Definir qué debe conservar ControlPyme para poder responder, ante cualquier operación relevante:

> ¿Qué ocurrió, cuándo, quién lo hizo, qué información existía en ese momento, qué propuso la IA, qué confirmó o corrigió una persona, qué documento/evidencia lo respaldaba y qué efecto financiero produjo?

El objetivo no es crear un gestor documental complejo. El objetivo es garantizar:

- trazabilidad financiera;
- reconstrucción histórica;
- explicabilidad;
- integridad;
- correcciones auditables;
- evidencia de procedencia;
- investigación de errores;
- capacidad de demostrar por qué una cifra existe.

Principio rector:

```text
origen
↓
evidencia
↓
interpretación/propuesta, si existió
↓
actor y confirmación
↓
hecho oficial
↓
relaciones y efectos derivados
↓
correcciones/reemplazos posteriores
```

---

# 2. Principios de reconstrucción histórica

## D-AUD-001 — La historia financiera no se reconstruye únicamente desde el estado actual

No basta con conocer el valor vigente si existieron valores anteriores materialmente relevantes.

## D-AUD-002 — `AuditEvent` registra historia, no reemplaza al hecho

`AuditEvent` describe acciones y cambios sobre hechos de dominio. No sustituye a Sale, Expense, Collection, Payment, Invoice, CashMovement u otro objeto fuente de verdad.

## D-AUD-003 — Todo evento material debe poder responder qué ocurrió

Debe poder reconstruirse, según corresponda:

- qué pasó;
- qué objeto afectó;
- cuándo;
- quién o qué actor lo produjo;
- canal;
- acción/comando origen;
- valores relevantes antes;
- valores relevantes después;
- motivo;
- Evidence relacionada;
- AIProposal relacionada;
- operación resultante;
- correlación con otros eventos del mismo flujo.

## D-AUD-004 — Se distinguen actor humano, sistema, IA y fuente externa

- `HUMAN`: Usuario autorizado.
- `SYSTEM`: regla determinista del dominio.
- `AI`: proceso de interpretación/propuesta.
- `EXTERNAL`: fuente externa confiable.

La IA no aparece como actor que confirmó un hecho financiero material en el MVP.

## D-AUD-005 — Actor de sistema y actor económico son conceptos distintos

## D-AUD-006 — Todo evento relevante conserva canal

Valores conceptuales iniciales: Web, WhatsApp, Importación, Sistema y API/integración futura.

---

# 3. Creación, cambios y causalidad

## D-AUD-007 — Crear un hecho financiero genera trazabilidad auditable

## D-AUD-008 — Las consecuencias deterministas importantes deben poder explicar su causa

## D-AUD-009 — Un cambio puramente derivado del paso del tiempo no requiere fingir una edición humana

## D-AUD-010 — Toda modificación persistente relevante conserva before/after

## D-AUD-011 — Una revisión material conserva snapshot suficiente de ambos estados

## D-AUD-012 — Las correcciones materiales exigen motivo

## D-AUD-013 — Reasignar conserva la relación anterior

Una Allocation o Reconciliation reemplazada no se borra.

## D-AUD-014 — Los hechos derivados deben permitir seguir causalidad

## D-AUD-015 — Un flujo compuesto conserva un contexto de correlación

---

# 4. Historial, estado vigente y reconstrucción

## D-AUD-016 — Historial visible y auditoría completa son capas distintas

## D-AUD-017 — Cada objeto material debe poder mostrar su historia relevante

Al menos: Sale, Invoice, Collection, Expense, Payment, CashMovement, Commission, TaxObligation, PartnerWithdrawal, Reconciliation, Document y AIProposal.

## D-AUD-018 — Un mismo evento puede aparecer contextualizado desde varios objetos sin duplicarse conceptualmente

## D-AUD-019 — No toda modificación de una proyección genera AuditEvent

## D-AUD-020 — ControlPyme debe poder reconstruir qué se sabía en un momento histórico

## D-AUD-021 — Se distinguen valor vigente y valores históricos

## D-AUD-022 — No todo KPI histórico exige snapshots precomputados

## D-AUD-023 — Los cambios de configuración con efecto futuro conservan historial

## D-AUD-024 — Acceso al objeto no implica acceso irrestricto a auditoría técnica

## D-AUD-025 — Observabilidad técnica no es Evidence financiera

---

# 5. Política de conservación

## D-AUD-026 — La retención se define por relevancia funcional, no por tipo de almacenamiento

## D-AUD-027 — No existe hard delete ordinario de hechos financieros confirmados

No se eliminan físicamente mediante una operación normal Sale, Invoice, Collection, Expense, Payment, CashMovement, Allocation, Reconciliation confirmada, Commission, TaxObligation, PartnerWithdrawal, EconomicAdjustment, Refund, MonetaryReversal ni CashAdjustment.

## D-AUD-028 — Artefactos no confirmados pueden tener política de descarte

Si intervinieron en una decisión material, debe preservarse información suficiente sobre su participación.

## D-AUD-029 — BASE-12 no fija años concretos de conservación

Clases funcionales:

- `RET-1`: historia financiera esencial.
- `RET-2`: Evidence vinculada a hechos oficiales.
- `RET-3`: antecedentes de interpretación.
- `RET-4`: telemetría técnica efímera.

---

# 6. Importaciones, tiempos e identidad histórica

## D-AUD-030 — Todo proceso de importación tiene identidad funcional propia

Debe poder conocerse origen, actor, timestamps, registros aceptados, duplicados, errores, Movimientos creados/reutilizados y pendientes.

## D-AUD-031 — Fechas técnicas y financieras son distintas

Se distinguen conceptualmente `occurred_at/effective_at`, `received_at`, `recorded_at`, `processed_at`, `proposed_at`, `confirmed_at` y `corrected_at`.

## D-AUD-032 — Timestamp técnico no sustituye fecha económica

## D-AUD-033 — Los timestamps preservan un instante inequívoco

## D-AUD-034 — Debe poder reconstruirse el orden lógico de eventos simultáneos

## D-AUD-035 — Desactivar un Usuario no elimina su autoría histórica

## D-AUD-036 — La autoría histórica no se reasigna

## D-AUD-037 — El historial identifica al actor aunque cambien sus datos de perfil

## D-AUD-038 — Eliminar o anonimizar identidad no puede destruir trazabilidad financiera requerida

---

# 7. Acceso, exportación e integridad operacional

## D-AUD-039 — Ver un objeto no implica ver todos sus artefactos sin restricción

## D-AUD-040 — Evidence hereda por defecto el alcance del objeto respaldado, sujeto a restricciones adicionales

## D-AUD-041 — La presentación puede ocultar datos sensibles sin modificar el original

## D-AUD-042 — Una URL de Document nunca constituye autorización

## D-AUD-043 — Las lecturas ordinarias no requieren AuditEvent financiero por defecto

## D-AUD-044 — Un objeto material debe poder generar vista/exportación de trazabilidad

## D-AUD-045 — Administradores pueden extraer historial relevante por período/filtro

## D-AUD-046 — Una exportación es representación, no nueva fuente de verdad

## D-AUD-047 — Un AuditEvent material no se edita como registro ordinario

## D-AUD-048 — Las correcciones de auditoría también son auditables

## D-AUD-049 — Eliminar/inactivar una entidad maestra no elimina hechos dependientes

## D-AUD-050 — Debe preservarse semántica histórica suficiente de datos maestros

## D-AUD-051 — Valores configurables congelados en un hecho quedan como snapshot o equivalente

## D-AUD-052 — BASE-13 clasificará configuración entre snapshot y referencia histórica

## D-AUD-053 — Toda Proposal que origine/modifique un hecho oficial conserva su versión material relevante

## D-AUD-054 — Proposals rechazadas sin efecto pueden tener retención limitada

## D-AUD-055 — No es requisito funcional conservar indefinidamente raw prompts/responses completos

## D-AUD-056 — Si OCR/Transcript contribuyó a un hecho, debe conservarse información suficiente para reproducir la interpretación

## D-AUD-057 — Un modelo nuevo no vuelve automáticamente Evidence histórica a Revisión ni modifica hechos

## D-AUD-058 — Incidencias de integridad relevantes alimentan Revisión/administración

## D-AUD-059 — Cambios de permisos relevantes quedan auditados

## D-AUD-060 — Security audit y financial audit se relacionan pero no se fusionan

## D-AUD-061 — Perder permiso actual impide acceso futuro sin borrar participación histórica

## D-AUD-062 — Las acciones automáticas deterministas identifican la regla que las produjo

## D-AUD-063 — Cambiar una regla futura no vuelve ambiguos resultados históricos

---

# 8. Cobertura y catálogo funcional de auditoría

## D-AUD-064 — Se auditan decisiones y cambios materiales, no cada recalculación derivada

## D-AUD-065 — El catálogo se organiza por familias

- `AUD-CREATE`;
- `AUD-UPDATE`;
- `AUD-RELATION`;
- `AUD-MONEY`;
- `AUD-CORRECTION`;
- `AUD-DOCUMENT`;
- `AUD-AI`;
- `AUD-CONFIG`;
- `AUD-ACCESS`;
- `AUD-INTEGRITY`.

## D-AUD-066 — Los estados derivados de Venta no necesitan eventos propios

## D-AUD-067 — Registrar Cobro y asignarlo pueden compartir correlación sin ser el mismo hecho

## D-AUD-068 — Clasificar un Movimiento no reescribe su origen

## D-AUD-069 — La Comisión generada automáticamente conserva causalidad y regla

## D-AUD-070 — Una ocurrencia recurrente conserva la regla origen

## D-AUD-071 — Propuesta y decisión de Conciliación se conservan separadamente

## D-AUD-072 — Una Allocation histórica no cambia silenciosamente de importe u objetivo

## D-AUD-073 — Auditoría de IA no exige razonamiento interno privado del modelo

## D-AUD-074 — Before/after de configuración debe explicar efecto temporal

## D-AUD-075 — Cada operación material cumple cobertura mínima

| Operación | Actor | Evidence | Before/After | Causalidad | Resultado |
|---|---:|---:|---:|---:|---:|
| Crear Venta | Sí | Sí | Creación | Sí | Sale |
| Corregir Venta | Sí | Cuando exista | Sí | Sí | Sale/Ajuste |
| Registrar Invoice | Sí | Document | Creación | Sí | Invoice |
| Conciliar Invoice | Sí | Proposal/Evidence | Relación previa/nueva | Sí | Reconciliation + Allocation |
| Registrar Cobro | Sí | Según flujo | Creación | Sí | Collection + CashMovement |
| Imputar Cobro existente | Sí | Existente | Allocation before/after | Sí | CxC/Commission |
| Registrar Gasto | Sí | Según origen | Creación | Sí | Expense |
| Registrar Pago | Sí | Según flujo | Creación | Sí | Payment + CashMovement |
| Reasignar Pago | Sí | Existente | Sí | Sí | nueva Allocation |
| Transferencia | Sí | Referencia | Creación | Sí | 2 CashMovements |
| Retiro | Sí | Según política | Creación | Sí | Withdrawal + CashMovement |
| Ajuste económico | Sí | Cuando aplique | Sí | Sí | EconomicAdjustment |
| Reversión monetaria | Sí/Sistema externo | Sí | Sí | Sí | nuevo Movimiento |
| Cambiar Comisión | Sí | Configuración | Sí | Sí | config futura |
| Confirmar TaxObligation | Sí | Recomendable/requerida | Creación | Sí | obligación |
| Reemplazar Document | Sí/Sistema | ambos Documents | Sí | Sí | supersesión |

## D-AUD-076 — Analytics ordinario no genera AuditEvent financiero

## D-AUD-077 — Un intento rechazado por dominio no crea hecho financiero

## D-AUD-078 — Acciones no autorizadas pertenecen al security audit, no a la historia financiera

## D-AUD-079 — El historial no declara completado un flujo que no alcanzó commit

## D-AUD-080 — Operaciones compuestas preservan una correlación causal

## D-AUD-081 — Fuentes externas no se presentan como Usuarios humanos

## D-AUD-082 — El historial de Proposal muestra cambios materiales entre versiones

## D-AUD-083 — La confirmación humana se asocia exactamente a la versión material presentada

## D-AUD-084 — Si la validación final cambia materialmente el preview, debe revalidarse/reconfirmarse

## D-AUD-085 — CashMovement conserva fecha efectiva y fecha de registro

## D-AUD-086 — “Estado efectivo a fecha T” y “estado conocido en fecha T” son consultas distintas

## D-AUD-087 — No es obligatorio almacenar una curva completa de Forecast en cada cambio

## D-AUD-088 — Dashboard no se guarda como snapshot de verdad

## D-AUD-089 — Una exportación de auditoría indica fecha de generación y criterios

## D-AUD-090 — Objetos materiales tienen identificadores estables

## D-AUD-091 — Las referencias históricas no pueden quedar silenciosamente rotas

---

# 9. Catálogo funcional de eventos

## AUD-SALE

- `SALE_CONFIRMED`;
- `SALE_METADATA_UPDATED`;
- `SALE_MATERIAL_CORRECTED`;
- `SALE_EXPECTED_COLLECTION_DATE_CHANGED`;
- `SALE_ADJUSTMENT_CREATED`;
- `SALE_CANCELLED_OR_REVERSED`;
- `SALE_WRITEOFF_CREATED`;
- `SALE_COMMERCIAL_REDUCTION_CREATED`.

## AUD-INVOICE

- `INVOICE_REGISTERED`;
- `INVOICE_DATA_CORRECTED`;
- `INVOICE_REPLACED`;
- `INVOICE_INVALIDATED`;
- `INVOICE_DOCUMENT_LINKED`;
- `INVOICE_DOCUMENT_UNLINKED_OR_REPLACED`;
- `INVOICE_DIFFERENCE_DETECTED`;
- `INVOICE_DIFFERENCE_RESOLVED`.

## AUD-COLLECTION

- `COLLECTION_CONFIRMED`;
- `COLLECTION_LINKED_TO_EXISTING_CASH_MOVEMENT`;
- `COLLECTION_IDENTIFIED`;
- `COLLECTION_ALLOCATION_CREATED`;
- `COLLECTION_ALLOCATION_REPLACED`;
- `COLLECTION_REVERSED`;
- `COLLECTION_REFUND_CREATED`;
- `COLLECTION_DUPLICATE_RESOLVED`.

## AUD-EXPENSE

- `EXPENSE_CONFIRMED`;
- `EXPENSE_METADATA_UPDATED`;
- `EXPENSE_MATERIAL_CORRECTED`;
- `EXPENSE_EXPECTED_PAYMENT_DATE_CHANGED`;
- `EXPENSE_ADJUSTMENT_CREATED`;
- `EXPENSE_CANCELLED_OR_REVERSED`;
- `EXPENSE_RECURRING_OCCURRENCE_LINKED`.

## AUD-PAYMENT

- `PAYMENT_CONFIRMED`;
- `PAYMENT_LINKED_TO_EXISTING_CASH_MOVEMENT`;
- `PAYMENT_ALLOCATION_CREATED`;
- `PAYMENT_ALLOCATION_REPLACED`;
- `PAYMENT_REVERSED`;
- `SUPPLIER_REFUND_CREATED`;
- `PAYMENT_DUPLICATE_RESOLVED`.

## AUD-CASH

- `CASH_MOVEMENT_CREATED`;
- `CASH_MOVEMENT_IMPORTED`;
- `CASH_MOVEMENT_CLASSIFIED`;
- `CASH_MOVEMENT_RECONCILED`;
- `CASH_MOVEMENT_RECONCILIATION_REPLACED`;
- `CASH_ADJUSTMENT_CREATED`;
- `MONETARY_REVERSAL_CREATED`;
- `ACCOUNT_TRANSFER_CONFIRMED`;
- `ACCOUNT_OBSERVED_BALANCE_RECORDED`;
- `ACCOUNT_RECONCILIATION_DIFFERENCE_DETECTED`;
- `ACCOUNT_RECONCILIATION_DIFFERENCE_RESOLVED`.

## AUD-COMMISSION

- `COMMISSION_GENERATED`;
- `COMMISSION_ADJUSTMENT_CREATED`;
- `COMMISSION_PAYMENT_ALLOCATED`;
- `COMMISSION_ALLOCATION_REPLACED`;
- `COMMISSION_FULLY_SETTLED` cuando sea útil.

## AUD-TAX

- `TAX_OBLIGATION_CONFIRMED`;
- `TAX_OBLIGATION_RECTIFIED`;
- `TAX_PAYMENT_ALLOCATED`;
- `TAX_ALLOCATION_REPLACED`;
- `TAX_OBLIGATION_SETTLED` cuando sea útil.

## AUD-PARTNER

- `PARTNER_WITHDRAWAL_CONFIRMED`;
- `PARTNER_WITHDRAWAL_CORRECTED`;
- `PARTNER_WITHDRAWAL_REVERSED`.

## AUD-RECURRING

- `RECURRING_RULE_CREATED`;
- `RECURRING_RULE_UPDATED`;
- `RECURRING_RULE_ACTIVATED`;
- `RECURRING_RULE_DEACTIVATED`;
- `RECURRING_OCCURRENCE_CREATED`;
- `RECURRING_OCCURRENCE_MATERIALIZED`;
- `RECURRING_OCCURRENCE_OMITTED`.

## AUD-RECONCILIATION

- `RECONCILIATION_PROPOSED`;
- `RECONCILIATION_CONFIRMED`;
- `RECONCILIATION_REJECTED`;
- `RECONCILIATION_REPLACED`;
- `RECONCILIATION_DIFFERENCE_RECORDED`.

## AUD-ALLOCATION

- `ALLOCATION_CREATED`;
- `ALLOCATION_REPLACED`;
- `ALLOCATION_REVERTED`.

## AUD-DOCUMENT

- `DOCUMENT_RECEIVED`;
- `DOCUMENT_PROCESSING_STARTED`;
- `DOCUMENT_PROCESSED`;
- `DOCUMENT_PROCESSING_FAILED`;
- `DOCUMENT_CLASSIFICATION_PROPOSED`;
- `DOCUMENT_CLASSIFICATION_CONFIRMED`;
- `DOCUMENT_LINKED`;
- `DOCUMENT_LINK_REPLACED`;
- `DOCUMENT_MARKED_DUPLICATE`;
- `DOCUMENT_SUPERSEDED`;
- `DOCUMENT_INTEGRITY_FAILURE`.

## AUD-AI

- `AI_PROPOSAL_CREATED`;
- `AI_PROPOSAL_VERSION_CREATED`;
- `AI_PROPOSAL_ACCEPTED`;
- `AI_PROPOSAL_CORRECTED_AND_ACCEPTED`;
- `AI_PROPOSAL_REJECTED`;
- `AI_PROPOSAL_SUPERSEDED`;
- `AI_PROCESSING_FAILED`;
- `AI_REPROCESSING_EXECUTED`;
- `AI_CONFLICT_DETECTED`.

## AUD-CONFIG

- `COMPANY_SETTINGS_UPDATED`;
- `VAT_CONFIGURATION_UPDATED`;
- `SELLER_COMMISSION_RATE_UPDATED`;
- `FINANCIAL_ACCOUNT_CREATED`;
- `FINANCIAL_ACCOUNT_UPDATED`;
- `FINANCIAL_ACCOUNT_ACTIVATED`;
- `FINANCIAL_ACCOUNT_DEACTIVATED`;
- `FINANCIAL_ACCOUNT_CASH_INCLUSION_CHANGED`;
- `CATEGORY_CREATED_OR_UPDATED`;
- `RECURRING_RULE_UPDATED`.

## AUD-ACCESS

- `USER_CREATED`;
- `USER_ACTIVATED`;
- `USER_DEACTIVATED`;
- `USER_ROLE_CHANGED`;
- `USER_ACCESS_SCOPE_CHANGED`;
- `WHATSAPP_IDENTITY_LINKED`;
- `WHATSAPP_IDENTITY_UNLINKED`.

---

# 10. Evidence

## D-EVD-001 — Evidence responde qué respalda o de dónde proviene un dato/operación

## D-EVD-002 — Evidence puede ser primaria o derivada

## D-EVD-003 — Un campo material puede vincularse a Evidence específica

## D-EVD-004 — La confirmación humana no reemplaza la entrada original

## D-EVD-005 — Evidencias externas conservan identificadores de origen

## D-EVD-006 — Un movimiento importado conserva el registro externo que lo originó

## D-EVD-007 — Un tercero mencionado no se convierte automáticamente en User

## D-EVD-008 — No es necesario conservar indefinidamente todo el chat irrelevante

## D-EVD-009 — Evidence utilizada se conserva como fue recibida

## D-EVD-010 — Audio original y Transcript son capas separadas

## D-EVD-011 — Una entrada manual también tiene procedencia

## D-EVD-012 — No todas las operaciones necesitan archivo obligatorio

## D-EVD-013 — BASE-12 no impone Document universalmente obligatorio

## D-EVD-014 — Un Document puede respaldar objetos con visibilidades distintas

## D-EVD-015 — Un valor derivado material explica sus inputs

## D-EVD-016 — El saldo de Cuenta puede descomponerse hasta CashMovements

## D-EVD-017 — Un KPI puede drill-down hasta los hechos que lo forman

## D-EVD-018 — Evidence no necesita máquina de estados financiera

## D-EVD-019 — Reconciliation explica señales disponibles al decidir

## D-EVD-020 — Una corrección material puede adjuntar Evidence específica

## D-EVD-021 — Evidence contradictoria permanece accesible

## D-EVD-022 — Fuente vigente no significa única fuente conservada

Tipos funcionales iniciales de Evidence:

- `USER_INPUT`;
- `MESSAGE`;
- `DOCUMENT`;
- `EXTERNAL_RECORD`;
- `OCR_RESULT`;
- `TRANSCRIPT`;
- `HUMAN_CONFIRMATION`;
- `SYSTEM_DERIVATION`.

---

# 11. Document

## D-DOC-001 — `Document` representa el artefacto original recibido

## D-DOC-002 — El archivo original nunca se sobrescribe

## D-DOC-003 — Confirmar/corregir Invoice no modifica el Document original

## D-DOC-004 — OCR, thumbnails, transcripts y extracciones son derivados técnicos

## D-DOC-005 — Reprocesar genera nueva interpretación sin borrar la anterior relevante

## D-DOC-006 — Reemplazar un Document conserva el anterior

## D-DOC-007 — Marcar duplicado no implica eliminar la recepción funcional

## D-DOC-008 — Fallar procesamiento no elimina Evidence

## D-DOC-009 — Un Document puede originar varias unidades lógicas

## D-DOC-010 — Todo Document original tiene identidad verificable

Como mínimo debe poder asociarse a:

- ID;
- nombre original;
- tipo MIME;
- tamaño;
- fecha/hora de recepción;
- canal/origen;
- actor/remitente;
- hash/checksum;
- ubicación lógica.

## D-DOC-011 — Hash demuestra integridad de bytes, no veracidad del contenido

## D-DOC-012 — Todo derivado referencia original y proceso origen

## D-DOC-013 — Un derivado histórico usado en una decisión no se sobrescribe

## D-DOC-014 — Visualizar y descargar pueden tener permisos diferentes

## D-DOC-015 — Deduplicación física es compatible con múltiples identidades funcionales de recepción

## D-DOC-016 — Registro de Document sin bytes disponibles es incidencia de integridad

## D-DOC-017 — Una discrepancia de hash genera incidente técnico

## D-DOC-018 — BASE-12 reutiliza estados de Document definidos en BASE-04

### Procesamiento

- Recibido;
- Procesando;
- Procesado;
- Error.

### Vinculación

- Sin vincular;
- Parcialmente vinculado;
- Vinculado.

## D-DOC-019 — Estado documental y vida del artefacto son dimensiones independientes

---

# 12. Invariantes de auditoría

## INV-AUD-001
Toda operación material puede reconstruirse desde origen hasta estado vigente.

## INV-AUD-002
Corregir no equivale a borrar historia.

## INV-AUD-003
`Document original ≠ OCR ≠ AIProposal ≠ operación financiera`.

## INV-AUD-004
Un hecho confirmado no se elimina mediante operación ordinaria.

## INV-AUD-005
Desactivar una entidad no destruye su historia.

## INV-AUD-006
El archivo original no se sobrescribe.

## INV-AUD-007
Un reprocesamiento no reemplaza silenciosamente el antecedente utilizado.

## INV-AUD-008
Hash de bytes no equivale a autenticidad financiera.

## INV-AUD-009
Fecha económica/monetaria no equivale a fecha de registro.

## INV-AUD-010
Desactivar/eliminar acceso de un Usuario no elimina su autoría histórica.

## INV-AUD-011
Acceso al hecho no implica acceso irrestricto a toda Evidence.

## INV-AUD-012
Una exportación no es fuente de verdad.

## INV-AUD-013
Telemetría técnica no equivale a auditoría financiera.

## INV-AUD-014
Una configuración material histórica no se reconstruye silenciosamente usando el valor actual.

## INV-AUD-015
Estados derivados no constituyen una segunda historia independiente.

## INV-AUD-016
Una relación material sustituida conserva la relación anterior.

## INV-AUD-017
Una confirmación humana está ligada a una versión concreta de los datos presentados.

## INV-AUD-018
Una operación fallida nunca aparece como confirmada en el historial funcional.

## INV-AUD-019
Toda consecuencia determinista material puede explicar su causa y regla.

## INV-AUD-020
Toda Evidence contradictoria relevante permanece disponible para explicar la decisión final.

---

# 13. Criterios funcionales de aceptación del MVP

1. Una Venta confirmada conserva actor, canal y timestamp de confirmación.
2. Una Venta creada desde WhatsApp conserva el mensaje/Evidence que la originó.
3. Una Proposal aceptada continúa accesible como antecedente.
4. Una Proposal corregida conserva la versión material anterior.
5. Confirmar una versión distinta de la presentada debe fallar.
6. Una corrección material conserva before/after y motivo.
7. Una Allocation reemplazada conserva la anterior.
8. Una Reconciliation reemplazada conserva propuesta y decisión originales.
9. Un Collection puede recorrerse hasta su CashMovement.
10. Un CashMovement importado puede recorrerse hasta su registro externo.
11. Clasificar un CashMovement no cambia su origen.
12. Una Commission puede explicar Sale, Collection, Allocation, porcentaje y regla.
13. Un Payment puede recorrerse hasta Cuenta y obligaciones asignadas.
14. Un Refund/Reversal conserva vínculo con la operación que corrige.
15. Un Document original no puede sobrescribirse.
16. Un Document reprocesado conserva interpretaciones relevantes anteriores.
17. El hash permite comprobar integridad de bytes.
18. Un hash igual no crea automáticamente una única identidad funcional de recepción.
19. Un Document procesado puede permanecer sin vincular.
20. Un Document con error de procesamiento no desaparece.
21. Un PDF puede respaldar más de una unidad lógica.
22. Una Invoice corregida no modifica el PDF original.
23. Un User inactivado continúa siendo autor histórico.
24. Cambiar el nombre del User no destruye identificación histórica.
25. Cambiar porcentaje de Comisión no altera snapshots de Sales anteriores.
26. Inactivar una FinancialAccount no elimina CashMovements históricos.
27. Inactivar Customer/Supplier/Seller no elimina hechos relacionados.
28. Un Seller no obtiene acceso a todo un extracto bancario por estar relacionado con una fila.
29. Una URL directa a Evidence vuelve a comprobar autorización.
30. Una exportación de auditoría no se utiliza como fuente de verdad.
31. Telemetría técnica no reemplaza auditoría financiera.
32. Un fallo transaccional no deja AuditEvent funcional que afirme falsamente éxito.
33. Una acción no autorizada no modifica dominio.
34. Una operación compuesta conserva correlación causal.
35. Consecuencias derivadas no generan dobles fuentes de verdad.
36. Puede reconstruirse qué campos estaban vigentes antes y después de una corrección.
37. Puede distinguirse fecha efectiva de fecha de registro.
38. Puede distinguirse actor del sistema de actor económico.
39. Evidence contradictoria no elimina ninguna fuente.
40. Puede reconstruirse la versión exacta de Proposal confirmada.
41. Cambios materiales de configuración quedan auditados.
42. Cambios de rol/acceso quedan auditados.
43. La IA nunca aparece como humano confirmante de operación material en MVP.
44. Un KPI material puede drill-down hasta hechos explicativos.
45. El saldo de una Cuenta puede descomponerse hasta CashMovements individuales.
46. Puede diferenciarse estado efectivo histórico de estado conocido históricamente.
47. Una incidencia de integridad documental puede detectarse y hacerse visible.
48. Borrar/desactivar una entidad maestra no rompe referencias históricas.
49. Identificadores de objetos materiales permanecen estables.
50. Una corrección financiera nunca depende de borrar el hecho original.

---

# 14. Refinamientos de dominio confirmados

Candidatos formales para el modelo consolidado v1.0:

- `AuditEvent`;
- `Evidence`;
- `Document`;
- `AIProposal`;
- versión de `AIProposal`;
- correlation/causal reference;
- identidad externa de Evidence;
- OCR/Transcript como Evidence derivada;
- relación de supersesión documental;
- `ImportBatch` o equivalente;
- snapshot/versionado de configuración material;
- proveniencia por campo material.

No se decide que todos deban materializarse como tablas independientes.

---

# 15. Lo que BASE-12 no decide

Se difiere principalmente a CPY-BASE-13:

- event sourcing sí/no;
- tablas físicas;
- JSON schemas;
- object storage;
- proveedor de almacenamiento;
- algoritmo de hashing;
- cifrado;
- gestión de claves;
- backups;
- WORM/append-only técnico;
- duración concreta de cada RET-*;
- política jurídica por país;
- snapshots;
- retención de raw prompts;
- retención de logs;
- URLs firmadas;
- malware scanning;
- límites de tamaño;
- MIME definitivos;
- arquitectura de importación;
- correlation IDs distribuidos;
- masking técnico;
- formatos concretos de exportación.

---

# 16. Resultado de la etapa

CPY-BASE-12 deja cerrados para baseline inicial:

- modelo de `AuditEvent`;
- modelo funcional de Evidence;
- Document original y derivados;
- historial visible vs auditoría completa;
- before/after;
- causalidad y correlación;
- correcciones y reemplazos;
- retención funcional;
- integridad documental;
- identidad histórica;
- timestamps;
- permisos sobre Evidence;
- exportación;
- catálogo de eventos;
- estados documentales reutilizados;
- criterios funcionales de aceptación.

La siguiente etapa es **CPY-BASE-13 — Requisitos no funcionales y arquitectura técnica**.

<!-- END CPY-BASE-12 v0.1 -->


---

## FUENTE CPY-BASE-13 v0.1

**Archivo original:** `13_requisitos_no_funcionales_arquitectura_tecnica_v0.1.md`

<!-- BEGIN CPY-BASE-13 v0.1 -->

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

<!-- END CPY-BASE-13 v0.1 -->


---

## FUENTE CPY-BASE-14 v0.2

**Archivo original:** `14_roadmap_github_backlog_plan_implementacion_v0.2.md`

<!-- BEGIN CPY-BASE-14 v0.2 -->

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

<!-- END CPY-BASE-14 v0.2 -->


---

---

# PARTE II — DESIGN BASELINE

> **`CPY-DESIGN-BASELINE v0.1 · SUPERSEDED`**
> La baseline de diseño v0.1, incorporada en `CPY-MASTER-SOURCE v0.1`, fue redactada antes del trabajo visual completo y antes de cerrar la cobertura de superficies. Queda retirada como contenido vigente y sustituida íntegramente por la v1.0 que sigue. Su índice histórico está en la sección 1 de este documento; sus dos gaps se clasificaron individualmente en la sección 5. **No deben coexistir dos baselines de diseño gobernando la implementación.**

# ControlPyme AI — Design Baseline v1.0
**Estado:** APPROVED · FROZEN FOR IMPLEMENTATION HANDOFF  
**Fecha de consolidación:** 2026-09-20  
**Supersede:** `CPY-DESIGN-BASELINE v0.1`  
**Coverage:** `A 52 · B 0 · C 0`  
**SCR:** `80 / 80`  
**Contextos non-route:** `11`  
**Contrato adicional:** `NEW-UX-AUD-001`  
**Design System:** `v1.5 · FROZEN FOR IMPLEMENTATION HANDOFF`  
**Componentes DS activos:** `73`
## 1. Propósito, autoridad y precedencia
Esta baseline consolida la representación UX/UI aprobada post-Claude. No redefine dominio, reglas financieras, persistencia, permisos, Commands ni arquitectura. La precedencia es: (1) `CPY-BASE-01…14`; (2) esta Design Baseline v1.0; (3) Design System v1.5; (4) Screen Coverage Matrix v2 / Traceability v1.0; (5) B1–B4 y prototipos como evidencia visual. Ante contradicción, prevalece el nivel superior hasta decisión explícita.
## 2. Principios no negociables
- evento económico ≠ documento ≠ movimiento de dinero;
- IA propone → dominio valida → reglas deterministas ejecutan → operación auditada;
- Confirmado ≠ Estimado ≠ Propuesto;
- no optimistic financial truth;
- negatives never hidden: importes negativos se muestran con signo y semántica;
- money direction ≠ severity;
- Evidence ≠ History ≠ Audit;
- AIProposal nunca es verdad financiera;
- configuración nueva no reescribe historia;
- corrección material ≠ edición ordinaria;
- Preview precede toda mutación material;
- `RESULT_UNKNOWN` no habilita reintento financiero ciego;
- responsive conserva semántica material;
- backend conserva autoridad de permisos y revalida en el Command;
- objetivo WCAG 2.2 AA.
## 3. Foundations y dirección visual
Dirección aprobada: **Libro de cuentas**. Superficies claras, fondo cálido/papel, reglas de 1px, radio mínimo, cero elevación ornamental, densidad de herramienta financiera operativa. Tipografía base IBM Plex Sans; cifras/IDs monetarios pueden usar variante mono. MVP light-only. Certainty siempre se expresa con forma/glyph/texto además de color; `PROPUESTO · IA` no puede confundirse con checkbox. No se usa tachado como semántica primaria de Original.
## 4. Arquitectura global
Sidebar: Inicio, Revisión, Ventas, Gastos, Caja, Forecast, Comisiones, Impuestos, Socios, Documentos, Auditoría, Configuración. Barra global: búsqueda, captura rápida, pendientes de Revisión, contexto Company y usuario. No hay selector multicompañía, centro de notificaciones ni período global universal. `Volver a origen` conserva filtros/orden/scroll. Búsqueda localiza y abre; no ejecuta acciones financieras.
## 5. Contextos non-route
Los 80 `SCR-*` no equivalen a 80 páginas. Once contratos se materializan como contexto transversal y no aumentan el conteo de superficies:
- `SCR-GLOBAL-001` — Shell — presente en las 52 superficies.
- `SCR-GLOBAL-002` — Navegación secundaria — módulos y workspaces.
- `SCR-GLOBAL-003` — Patrón de detalle canónico — superficies de detalle.
- `SCR-GLOBAL-004` — Búsqueda global — global bar.
- `SCR-GLOBAL-005` — Captura rápida — global bar.
- `SCR-REV-002` — Review Item integrado en Revisión (#2).
- `SCR-REV-003` — Contexto de resolución integrado en Revisión (#2).
- `SCR-REV-004` — Estado vacío de Revisión integrado en Revisión (#2).
- `SCR-CASHADJ-001` — Ajuste de Caja contextual — #27/#29/#32.
- `SCR-CONTEXT-001` — Historial contextual — detalles.
- `SCR-CONTEXT-002` — Evidence contextual — detalles y Commands materiales.

`NEW-UX-AUD-001` es un contrato de diseño adicional derivado de `CPY-BASE-12`, cubierto por la superficie #52 y fuera del conteo `SCR-*`.
## 6. Matriz de 52 superficies canónicas
| # | Módulo | Superficie | Contratos | Patrón | DS principal | Coverage | Gaps |
|---:|---|---|---|---|---|---|---|
| 1 | Inicio | Inicio / Dashboard | `SCR-HOME-001` | Panel analítico de posición | `shell`, `page-header`, `kpi`, `money-value`, `certainty` | A | — |
| 2 | Revisión | Revisión | `SCR-REV-001`, `SCR-REV-002`, `SCR-REV-003`, `SCR-REV-004` | Work queue + contexto de resolución | `review-queue`, `review-context`, `candidate-comparison`, `presence`, `evidence` | A | — |
| 3 | Ventas | Resumen de Ventas | `SCR-SAL-001` | Panel analítico de módulo | `page-header`, `secondary-nav`, `kpi`, `money-value`, `certainty` | A | — |
| 4 | Ventas | Ventas | `SCR-SAL-002` | Catálogo tabular | `worklist`, `filters`, `group-header`, `status-badges`, `money-value` | A | — |
| 5 | Ventas | Nueva Venta | `SCR-SAL-003` | Command material (hecho económico) | `form-material`, `money-input`, `date-input`, `entity-selector`, `financial-preview` | A | — |
| 6 | Ventas | Detalle de Venta | `SCR-SAL-004` | Detalle financiero | `page-header`, `breadcrumb`, `back-to-origin`, `status-badges`, `original-adjust-current` | A | — |
| 7 | Ventas | Cuentas por cobrar | `SCR-REC-001` | Worklist densa | `worklist`, `filters`, `group-header`, `status-badges`, `money-value` | A | — |
| 8 | Ventas | Facturas emitidas | `SCR-INV-SAL-001` | Catálogo tabular | `worklist`, `filters`, `status-badges`, `money-value`, `relationship-nav` | A | — |
| 9 | Ventas / Gastos | Detalle canónico de Factura | `SCR-INV-SAL-002`, `SCR-INV-EXP-002` | Detalle canónico de Invoice parametrizado por direction | `page-header`, `breadcrumb`, `back-to-origin`, `directional-invoice-detail`, `relationship-nav` | A | — |
| 10 | Ventas | Cobros | `SCR-COL-001` | Catálogo tabular | `worklist`, `filters`, `money-value`, `relationship-nav`, `status-badges` | A | — |
| 11 | Ventas | Registrar Cobro | `SCR-COL-002` | Command material | `form-material`, `money-input`, `date-input`, `entity-selector`, `allocation-editor` | A | — |
| 12 | Ventas | Detalle de Cobro | `SCR-COL-003` | Detalle financiero + acciones de corrección | `page-header`, `relationship-nav`, `allocation-editor (lectura)`, `before-after`, `financial-preview` | A | — |
| 13 | Ventas | Clientes | `SCR-CUST-001` | Catálogo tabular | `worklist`, `filters`, `money-value`, `status-badges`, `empty` | A | — |
| 14 | Ventas | Detalle de Cliente | `SCR-CUST-002` | Detalle financiero (contraparte) | `page-header`, `financial-position`, `relationship-nav`, `worklist`, `evidence` | A | — |
| 15 | Gastos | Resumen de Gastos | `SCR-EXP-001` | Panel analítico de módulo | `page-header`, `secondary-nav`, `kpi`, `money-value`, `certainty` | A | — |
| 16 | Gastos | Gastos | `SCR-EXP-002` | Catálogo tabular | `worklist`, `filters`, `group-header`, `status-badges`, `money-value` | A | — |
| 17 | Gastos | Nuevo Gasto | `SCR-EXP-003` | Command material (obligación) | `form-material`, `money-input`, `date-input`, `entity-selector`, `financial-preview` | A | — |
| 18 | Gastos | Detalle de Gasto | `SCR-EXP-004` | Detalle financiero | `page-header`, `status-badges`, `original-adjust-current`, `financial-position`, `relationship-nav` | A | — |
| 19 | Gastos | Cuentas por pagar | `SCR-PAYABLE-001` | Worklist densa | `worklist`, `filters`, `group-header`, `status-badges`, `money-value` | A | — |
| 20 | Gastos | Facturas recibidas | `SCR-INV-EXP-001` | Catálogo tabular | `worklist`, `filters`, `status-badges`, `money-value`, `relationship-nav` | A | — |
| 21 | Gastos | Pagos | `SCR-PAY-001` | Catálogo tabular | `worklist`, `filters`, `money-value`, `relationship-nav`, `status-badges` | A | — |
| 22 | Gastos | Registrar Pago | `SCR-PAY-002` | Command material | `payment-preview`, `form-material`, `money-input`, `date-input`, `entity-selector` | A | — |
| 23 | Gastos | Detalle de Pago | `SCR-PAY-003` | Detalle financiero | `page-header`, `relationship-nav`, `allocation-editor (lectura)`, `before-after`, `impact-block` | A | — |
| 24 | Gastos | Recurrentes · Reglas / Ocurrencias | `SCR-RECUR-001`, `SCR-RECUR-002`, `SCR-SET-007` | Workspace de reglas temporales (nuevo) | `secondary-nav`, `worklist`, `form-material`, `date-input`, `money-input` | A | — |
| 25 | Gastos | Proveedores | `SCR-SUP-001` | Catálogo tabular | `worklist`, `filters`, `money-value`, `status-badges`, `empty` | A | — |
| 26 | Gastos | Detalle de Proveedor | `SCR-SUP-002` | Detalle financiero (contraparte) | `page-header`, `financial-position`, `relationship-nav`, `worklist`, `evidence` | A | — |
| 27 | Caja | Resumen de Caja | `SCR-CASH-001`, `SCR-CASHADJ-001` | Panel analítico de posición | `kpi`, `money-value`, `certainty`, `financial-position`, `chart` | A | — |
| 28 | Caja | Cuentas financieras | `SCR-ACC-001`, `SCR-SET-005` | Catálogo tabular | `worklist`, `money-value`, `certainty`, `status-badges`, `alert` | A | — |
| 29 | Caja | Detalle de Cuenta | `SCR-ACC-002` | Detalle financiero | `page-header`, `financial-position`, `worklist`, `chart`, `alert` | A | — |
| 30 | Caja | Movimientos | `SCR-CASHMOV-001` | Worklist densa | `worklist`, `filters`, `group-header`, `status-badges`, `money-value` | A | — |
| 31 | Caja | Importar Movimientos | `SCR-CASHMOV-002` | Multi-object financial workbench (nuevo) | `form-material`, `evidence`, `worklist`, `candidate-comparison`, `financial-preview` | A | — |
| 32 | Caja | Detalle de Movimiento | `SCR-CASHMOV-003`, `SCR-CASHADJ-001` | Detalle financiero | `page-header`, `relationship-nav`, `financial-position`, `evidence`, `audit-timeline` | A | — |
| 33 | Caja | Transferencias | `SCR-TRF-001` | Catálogo tabular | `worklist`, `filters`, `money-value`, `relationship-nav`, `status-badges` | A | — |
| 34 | Caja | Registrar Transferencia | `SCR-TRF-002` | Command material | `form-material`, `money-input`, `date-input`, `entity-selector`, `financial-preview` | A | — |
| 35 | Caja | Detalle de Transferencia | `SCR-TRF-003` | Detalle financiero | `page-header`, `relationship-nav`, `financial-position`, `evidence`, `audit-timeline` | A | — |
| 36 | Caja | Conciliación de Cuenta | `SCR-ACCREC-001` | Multi-object financial workbench (nuevo) | `worklist`, `candidate-comparison`, `filters`, `money-value`, `financial-preview` | A | — |
| 37 | Forecast | Forecast · Proyección / Entradas / Salidas / Sin fecha | `SCR-FC-001`, `SCR-FC-002`, `SCR-FC-003`, `SCR-FC-004` | Forecast workspace (nuevo) | `forecast-block`, `chart`, `kpi`, `money-value`, `certainty` | A | — |
| 38 | Comisiones | Comisiones · Resumen / Pendientes / Pagadas / Por vendedor / Ajustes | `SCR-COM-001`, `SCR-COM-002`, `SCR-COM-003`, `SCR-COM-004`, `SCR-COM-006` | Workspace tabular con panel analítico | `secondary-nav`, `kpi`, `worklist`, `filters`, `money-value` | A | — |
| 39 | Comisiones | Detalle de Comisión | `SCR-COM-005` | Detalle financiero | `page-header`, `relationship-nav`, `financial-position`, `before-after`, `money-value` | A | — |
| 40 | Impuestos | Impuestos · Resumen / Estimaciones / Obligaciones / Pagos | `SCR-TAX-001`, `SCR-TAX-002`, `SCR-TAX-003`, `SCR-TAX-005` | Workspace fiscal · Resumen / Estimaciones / Obligaciones / Pagos | `secondary-nav`, `kpi`, `worklist`, `filters`, `money-value` | A | G-1, G-2, G-3 |
| 41 | Impuestos | Detalle de Obligación fiscal | `SCR-TAX-004` | Detalle financiero | `page-header`, `financial-position`, `original-adjust-current`, `relationship-nav`, `evidence` | A | G-1, G-2, G-3 |
| 42 | Socios | Socios · Resumen / Retiros / Socios | `SCR-PART-001`, `SCR-WITH-001`, `SCR-PART-002` | Workspace tabular con panel analítico | `secondary-nav`, `kpi`, `worklist`, `filters`, `money-value` | A | — |
| 43 | Socios | Detalle de Retiro | `SCR-WITH-002` | Detalle financiero | `page-header`, `relationship-nav`, `financial-position`, `impact-block`, `evidence` | A | — |
| 44 | Socios | Detalle de Socio | `SCR-PART-003` | Detalle financiero (contraparte) | `page-header`, `financial-position`, `worklist`, `relationship-nav`, `audit-timeline` | A | — |
| 45 | Documentos | Documentos · Todos / Sin vincular / Incidencias | `SCR-DOC-001`, `SCR-DOC-002`, `SCR-DOC-003` | Worklist densa + Evidence | `secondary-nav`, `worklist`, `filters`, `evidence`, `certainty` | A | — |
| 46 | Documentos | Detalle de Documento | `SCR-DOC-004` | Detalle de objeto de respaldo | `page-header`, `evidence`, `relationship-nav`, `certainty`, `candidate-comparison` | A | — |
| 47 | Configuración | Empresa | `SCR-SET-001` | Formulario de configuración | `page-header`, `form-material (sin commit financiero)`, `entity-selector`, `alert`, `evidence` | A | — |
| 48 | Configuración | Fiscal / IVA | `SCR-SET-002` | Formulario de configuración con vigencias | `page-header`, `form-material`, `date-input`, `money-input`, `alert` | A | G-2 |
| 49 | Configuración | Usuarios y acceso | `SCR-SET-003` | Catálogo tabular + formulario de configuración sensible | `page-header`, `worklist`, `form-material`, `entity-selector`, `before-after` | A | G-4 |
| 50 | Configuración | Vendedores | `SCR-SET-004` | Catálogo tabular | `worklist`, `form-material`, `money-value`, `certainty`, `alert` | A | — |
| 51 | Configuración | Categorías | `SCR-SET-006` | Catálogo tabular + formulario de configuración | `worklist`, `form-material`, `alert`, `audit-timeline`, `status-badges` | A | — |
| 52 | Auditoría | Auditoría global | `NEW-UX-AUD-001` | Auditoría global material + detalle + export | `filters`, `audit-event-row`, `audit-change-detail`, `export-context-summary`, `before-after` | A | G-4, G-5, G-6, G-7 |

## 7. Patrones transversales
**Listas.** Distinguir catálogo de hechos, worklist de posiciones, libro monetario y agregación analítica. Cada fila declara qué representa; filtros de dimensiones distintas se combinan; estados multidimensionales no se colapsan; `empty` ≠ `no results`.  
**Detalle financiero.** Zonas: identidad/estado; posición; relaciones; dinero real; Evidence/Reconciliation; History; acciones. Original ± ajustes = vigente; settlement reduce saldo sólo donde el dominio lo define.  
**Forms materiales.** `CONTEXT → CAPTURE → PREVALIDATION → PREVIEW → CONFIRMATION → PROCESSING → COMMIT → DETAIL/RESULT`. No generic Save, no autosave financiero, no optimistic truth, double-click protegido por UI + idempotencia backend.  
**Review.** Cola única para Dinero y cuentas, Conciliación, Documentos/IA y Planificación. Rechazar Proposal no cancela el hecho. No bulk material confirm.  
**Responsive.** Desktop primario; tablet/móvil soportados; stress 420 px. Se puede reordenar/apilar, nunca ocultar identidad, importe, fecha, estado/certainty, saldo/dirección, warning o acción crítica del patrón.
## 8. Certainty y authority
| Concepto | Semántica | Authority |
|---|---|---|
| CONFIRMADO | hecho/obligación/posición confirmada | dominio |
| ESTIMADO | estimación explícita | proyección determinista, nunca truth confirmada |
| PROPUESTO | Proposal humana/IA pendiente de confirmación | no authority |
| FC-1 | obligación confirmada | Forecast |
| FC-2 | derecho confirmado / cobro esperado | Forecast |
| FC-3 | estimación planificada | Forecast |
| FC-4 | condicional | Forecast |
| AI confidence | confianza de Proposal/candidato | no autoridad financiera |

Los cálculos deterministas, incluido TaxEstimate, no usan `alta/media/baja confidence`.
## 9. Estados multidimensionales
- Document: processing state + linkage state; access restriction es dimensión separada.
- FinancialAccount: active/inactive + included/excluded + reconciliation condition.
- Invoice: direction + document allocation state + Evidence/processing cuando aplique.
- Membership: INVITED/ACTIVE/SUSPENDED/DEACTIVATED; no absorbe Seller/Partner/IdP state.
No se permite mega-status que oculte dimensiones materiales.
## 10. Caja y Forecast
Caja actual deriva de movimientos reales. Movimiento importado confiable sin clasificar sigue siendo Caja confirmada; clasificarlo no vuelve a mover Caja. Transferencia = una operación + dos movimientos, efecto consolidado cero; fee separada. Observed balance faltante ≠ 0. CashAdjustment es excepcional y privilegiado.

Forecast: una curva, horizonte 90 días, lecturas 30/60/90; FC1–FC4 sin ponderación probabilística. Anti-double-count por replacement: Recurring estimate→Expense; TaxEstimate→TaxObligation; potential commission→generated commission. Vencidos/no-date siguen reglas explícitas; `undated` ≠ `beyond horizon`.
## 11. Invoice
Invoice tiene **posición documental**, nunca saldo monetario propio. OUTBOUND usa `InvoiceSaleAllocation`; INBOUND usa `InvoiceExpenseAllocation`. Collection liquida Sale mediante `CollectionSaleAllocation`; Payment liquida Expense mediante `PaymentExpenseAllocation`. No existen `CollectionInvoiceAllocation` ni `PaymentInvoiceAllocation`. `relatedSettlementContext` es READ-ONLY y derivado. Si una Invoice OUTBOUND no tiene Sale candidata: neto sin asignar → diferencia documental → Review; se puede buscar/elegir Sale, proponer una Sale o dejar pendiente; nunca crearla automáticamente.
## 12. Tax
`TaxEstimate` = ESTIMADO; `TaxObligation` = CONFIRMADO; Payment es el objeto monetario canónico. Para una misma realidad, Estimate y Obligation no se suman; la obligación reemplaza la estimación preservando historia y referencia. `No calculable` nunca se muestra como `$0`. IVA crédito computable se confirma por Invoice recibida y se presenta como SIN DETERMINAR / NO COMPUTABLE / PARCIAL / COMPUTABLE.
## 13. Documents, Evidence y provenance
Original immutable. `StoredBlob` ≠ `DocumentReceipt` ≠ `Document`. Derivados OCR/transcript/interpretation son versionados. `DocumentUnit`, `ProcessingRun`, `SegmentationVersion`, `InterpretationVersion` y `ProposalVersion` conservan provenance. Physical duplicate, duplicate receipt y economic duplicate son problemas distintos. Latest interpretation no equivale automáticamente a correct. Evidence puede ser USER_INPUT, MESSAGE, DOCUMENT, EXTERNAL_RECORD, OCR_RESULT, TRANSCRIPT, HUMAN_CONFIRMATION o SYSTEM_DERIVATION.
## 14. Configuración y acceso
Fiscal config se versiona con `effective_from`; estados visuales: HISTORICAL, CURRENT, SCHEDULED, SUPERSEDED, CANCELLED. `economic_date` selecciona la versión aplicable; hechos confirmados conservan snapshot y no se recalculan por cambio futuro. Roles visibles: ADMIN, OPERATOR, SELLER, OWNER. Membership: INVITED, ACTIVE, SUSPENDED, DEACTIVATED. `ACTIVE + SELLER` exige exactamente una asociación Seller válida del mismo workspace. Siempre debe quedar ≥1 `ACTIVE + ADMIN`. Cambios de acceso incrementan `authorization_version` y fuerzan invalidación/reconstrucción del ActorContext. No permission builder ni passwords gestionados por ControlPyme.
## 15. Audit y export
Auditoría global (#52) consulta AuditEvents materiales; scopes Financial, Security e Integrity se distinguen aunque compartan superficie. Audit no es activity feed, log técnico, editor, revert tool ni time machine. `audit-change-detail` usa before/after cuando existe; si no, provenance/reference sin inventar snapshot. Export CSV/XLSX es representación derivada, reautorizada en backend, limitada al scope del actor y con metadata contextual; no incluye Evidence binaria ni secretos.
## 16. Design System v1.5 — inventario normalizado
El DS v1.5 es incremental sobre v1→v1.1→v1.2→v1.3→v1.4. B4 promovió `directional-invoice-detail`, `estimate-confirmed-pair`, `audit-event-row`, `audit-change-detail`, `export-context-summary`. `replacement-reference` está REJECTED. `temporal-series-diff` queda `DEFERRED · NON-BLOCKING DESIGN CANDIDATE`.

| ID | Grupo | Propósito | Variantes | Estados | Responsive / noHide |
|---|---|---|---|---|---|
| `shell` | Estructura | Contener toda la aplicación: global bar, sidebar y área de contenido. | desktop (sidebar fija); tablet (sidebar comprimida); estrecho (sidebar en menú) | normal | En <768px la sidebar colapsa a menú; el indicador de Revisión y la captura rápida permanecen accesibles. Nunca oculta el indicador de Revisión ni el contexto de empresa. |
| `sidebar` | Estructura | Navegación funcional de los 12 módulos agrupados por naturaleza. | grupos: Posición · Ciclo comercial · Obligaciones y socios · Respaldo | default; activo (peso 600 + filete de 3px interactive/action); con contador | Comprime etiquetas antes de eliminar items; nunca elimina módulos. Ningún módulo desaparece por ancho. |
| `global-bar` | Estructura | Búsqueda global, captura rápida, indicador de Revisión, contexto de empresa y sesión. | completa; comprimida | normal; búsqueda activa | La búsqueda pasa a icono con etiqueta accesible; el resto permanece. Nunca oculta el contador de Revisión ni la moneda/empresa de contexto. |
| `secondary-nav` | Estructura | Navegación interna de un módulo o filtro de familias. | pestañas de módulo; pestañas de familia con contador; pestañas de detalle con contador de objetos | activa; inactiva | Scroll horizontal del conjunto de pestañas; nunca se eliminan pestañas. Ningún objeto queda fuera de vista sin quedar contado. |
| `page-header` | Estructura | Identidad de la superficie: breadcrumb, título, contexto, estados y acciones. | worklist; detalle canónico; operación material | normal; con incidencia | Las acciones secundarias pasan a lista; la primaria se mantiene visible. Nunca oculta identidad, estados ni acción primaria. |
| `breadcrumb` | Navegación | Situar el objeto en el dominio, no en la ruta técnica. | 2 niveles; 3 niveles | normal | Colapsa niveles intermedios con «…» conservando el primero y el actual. Nunca oculta el nivel actual ni el origen. |
| `back-to-origin` | Navegación | Volver a la cola de trabajo preservando filtros, orden y scroll. | con recuento de filtros; sin filtros activos | normal | Se mantiene siempre; puede reducirse a «← Cuentas por cobrar». Nunca pierde silenciosamente el estado de la worklist. |
| `kpi` | Datos | Presentar una posición o un agregado con su certeza, composición y drill-down. | posición actual; período; horizonte; agregado de vista filtrada | normal; $0 verificado; sin actividad; sin datos suficientes; no calculable + subtotal; loading | Rejilla de 4 → 2 → 1; ninguna métrica se elimina. Nunca convierte un no calculable en 0 ni presenta un subtotal como total oficial. |
| `money-value` | Datos | Escribir un importe de forma inequívoca. | confirmado; estimado (≈); propuesto (◇); delta (▲/▼); no calculable | positivo; negativo; cero | Se reduce de display a title antes de truncar; nunca se abrevia a «1,9 M» en superficies operativas. Nunca oculta, trunca ni convierte en cero un negativo. |
| `financial-position` | Datos | Mostrar juntas las cifras que suelen confundirse: económico, facturado, cobrado, saldo, CxC. | Venta; Cliente; Caja | completa; parcial; con no calculable | De 4 columnas a lista etiquetada. Nunca fusiona facturado con cobrado ni cobrado con saldo. |
| `original-adjust-current` | Datos | Conservar la historia del importe sin insinuar error. | matriz Neto/IVA/Total; par compacto; antes → después | sin ajustes; con ajustes | La matriz pasa a bloques apilados manteniendo las tres cifras. Nunca sobrescribe el original ni esconde el ajuste. |
| `certainty` | Semántica | Declarar si algo es Confirmado, Estimado o Propuesto. | badge; prefijo de cifra; trama de serie de gráfico | confirmado; estimado; propuesto | El badge puede abreviar la palabra, nunca eliminarla. Nunca presenta un Propuesto como Confirmado ni al revés. |
| `status-badges` | Semántica | Mostrar simultáneamente los ejes de estado de un objeto. | 4 ejes de Venta: cobro, facturación, vencimiento, Revisión; eje único; pila en celda | 1 a 4 badges | Se apilan; a 420px se conservan todos los ejes con carga activa. Nunca reduce los ejes a un badge único. |
| `review-indicator` | Semántica | Exponer la carga pendiente de Revisión visible en el scope del usuario. | global bar; sidebar; por familia | con críticas; sin críticas; cero | Siempre visible. Nunca cuenta items que el usuario no puede ver, ni omite los que ve pero no puede resolver. |
| `worklist` | Datos | Cola de trabajo densa donde una fila es un objeto con trabajo pendiente. | agrupada por urgencia; plana con orden libre; tabla de relación | normal; loading; empty; no results; fila con integridad crítica; sin permiso de acción | A <768px cada fila se convierte en tarjeta con identidad, importe, fecha crítica, estados y acción. Nunca oculta filas con saldo no calculable ni las ordena con un valor artificial. |
| `filters` | Datos | Restringir el conjunto con predicados reales y visibilidad permanente. | canónicos; adicionales; de stress/demostración (etiquetados) | activo; removible; ninguno | Los chips fluyen a varias líneas; no se colapsan en un icono. Nunca aplica un umbral monetario o de canal por defecto. |
| `group-header` | Datos | Encabezar un grupo conceptual con su recuento y su suma. | vencidas; vence hoy; próximas; sin fecha; prioridad de Revisión | con items; vacío (no se renderiza) | Se mantiene como cabecera de sección de tarjetas. Nunca agrupa sin declarar el criterio. |
| `form-material` | Formularios | Capturar los datos de una operación que moverá o imputará dinero. | Dinero; Identificación; Aplicaciones | vacío; válido; INVALID; bloqueado por STALE; readonly por origen (movimiento existente) | Una columna; el Preview pasa a bloque previo al CTA. Nunca oculta Allocations, impacto ni confirmación. |
| `money-input` | Formularios | Introducir un importe. | editable; derivado de origen (readonly); en celda de Allocation | normal; error; readonly; excede | Ocupa el ancho de su celda o campo; nunca ancho fijo en px dentro de tabla. Nunca acepta silenciosamente un valor que rompe la aritmética. |
| `date-input` | Formularios | Introducir o mostrar una fecha financiera. | fecha efectiva; vencimiento; fecha esperada; fecha económica | normal; readonly; vencida; stale | Mantiene la nota de significado. Nunca muestra una fecha sin decir qué significa. |
| `entity-selector` | Formularios | Elegir Cliente, Cuenta, Venta u otro objeto del dominio. | inline; con creación inline; precargado por contexto | vacío; elegido; no encontrado; sin permiso | Lista a pantalla completa en estrecho. Nunca revela entidades fuera del scope del usuario. |
| `allocation-editor` | Operación material | Repartir un importe entre Ventas mostrando el efecto en cada saldo. | una Venta; varias Ventas; con remanente | equilibrado; con remanente; sobre-aplicado (INVALID) | A 420px cada Allocation es un bloque con las tres cifras; nunca se elimina. Nunca convierte un remanente en saldo a favor por defecto. |
| `financial-preview` | Operación material | Mostrar el efecto exacto antes del commit. | panel permanente; resumen en modal; bloque en Revisión | válido; bloqueado; recalculado por STALE | Pasa a bloque inmediatamente anterior al CTA. Nunca se omite, ni siquiera cuando el impacto en Caja es nulo. |
| `impact-block` | Operación material | Declarar el efecto sobre Caja. | entrada; salida; sin cambio; indeterminado | +importe; −importe; sin cambio; ? sin confirmar | Siempre presente. Nunca sustituye «sin cambio» por $ 0 ni «? sin confirmar» por una cifra. |
| `before-after` | Operación material | Mostrar una corrección conservando el valor anterior. | par horizontal; fila de tabla; evento de historial | propuesto; confirmado | Se apila manteniendo ambos valores. Nunca borra el valor anterior. |
| `evidence` | Respaldo | Presentar archivos que respaldan hechos. | tarjeta de archivo; lista compacta; ausencia declarada | adjunta; pendiente de recibir; propuesta por IA sin vincular | Rejilla a lista. Nunca se confunde con el Historial ni sustituye a la Factura. |
| `audit-timeline` | Respaldo | Narrar qué cambió, cuándo, quién y con qué efecto. | completa; resumida en panel | normal; sin eventos (imposible tras el alta) | La columna de fecha pasa arriba del bloque. Nunca omite el efecto sobre Caja/CxC de cada evento. |
| `relationship-nav` | Navegación | Recorrer las identidades relacionadas sin fusionarlas. | mapa de 4 tarjetas; pestañas con contador; tabla de relación | normal; objeto parcialmente fuera de scope | Mapa a lista con contadores. Nunca presenta el importe de un objeto como si fuera de esta Venta. |
| `candidate-comparison` | Revisión | Comparar candidatos de conciliación con sus razones. | 2–3 candidatos; candidato único; sin candidatos | coincidencia alta; parcial; baja; empate declarado | Cada candidato es un bloque; las razones nunca se recortan. Nunca oculta razones en contra ni aplica un candidato automáticamente. |
| `review-queue` | Revisión | Cola única transversal ordenada por prioridad y antigüedad. | todas; por familia | con items; vacía; filtrada sin resultados | A 420px la cola completa se lista con cabecera de recuento. Nunca permite cerrar un item sin resolver su causa. |
| `review-context` | Revisión | Responder qué sabemos, qué falta, qué propone el sistema, Evidence e impacto de confirmar. | resolución simple; handoff material; bloqueada por permiso | normal; con presencia de otro usuario; revalidación STALE | Los cuatro bloques se apilan conservando impacto y acciones. Nunca presenta impacto como cierto cuando el resultado es indeterminado. |
| `presence` | Revisión | Indicar que otra persona está resolviendo el item ahora. | banner en contexto | activa | Se mantiene sobre el contexto. Nunca sustituye la revalidación autoritativa al resolver. |
| `alert` | Comunicación | Comunicar una condición que requiere lectura, distinguiendo incidencia de alerta informativa. | crítica; atención; informativa; éxito | con acción; sin acción | Ancho completo. Nunca llama incidencia a una alerta informativa. |
| `empty` | Estados | Declarar que no existe el objeto. | worklist vacía; sin Evidence; sin relaciones | normal | Bloque completo. Nunca se confunde con «sin resultados». |
| `no-results` | Estados | Declarar que la consulta no coincide. | con filtros activos | normal | Bloque completo. Nunca sugiere que no hay datos. |
| `insufficient-data` | Estados | Declarar que una cifra no puede calcularse. | por datos insuficientes (?); por inconsistencia de integridad | KPI; celda; agregado con subtotal | Mantiene el estado y el subtotal. Nunca sustituye por $ 0 ni exporta sólo las filas calculables. |
| `loading` | Estados | Indicar que los datos llegan. | esqueleto de tabla; esqueleto de KPI | normal | Igual en todos los anchos. Nunca finge una cifra. |
| `processing` | Estados | Indicar que una operación material está en curso. | pantalla de operación; en línea | normal | Centrado en la superficie. Nunca deja creer que ya se confirmó. |
| `recoverable-error` | Estados | Informar de un fallo antes del commit. | de operación; de lectura de datos | con reintento; con vuelta a captura | Bloque completo con acciones apiladas. Nunca ambigua sobre si hubo commit. |
| `stale` | Estados | Avisar de que el contexto cambió y bloquear la confirmación. | en captura; al resolver un Review Item; en datos de consulta | bloqueante; informativo | Aviso sobre el formulario y CTA bloqueado con explicación. Nunca deja confirmar sobre datos superados. |
| `result-unknown` | Estados | Representar una confirmación cuyo resultado no se conoce. | recuperación transitoria; escalada a Review Item | verificando; verificado con commit; verificado sin commit | Se mantiene completo. Nunca se muestra como éxito ni como fallo. |
| `success` | Estados | Mostrar el resultado registrado y los objetos afectados. | cobro; pago; corrección | normal | Rejilla a lista; los enlaces se apilan. Nunca omite qué movimiento se creó o reutilizó. |
| `modal-drawer` | Estructura | Confirmar (modal) o consultar en contexto (drawer). | modal de confirmación; drawer de lectura contextual | abierto; cerrado | A 420px el modal ocupa la pantalla; el drawer pasa a superficie propia. El modal nunca resume el impacto sin la cifra de Caja. |
| `forecast-block` | Datos | Proyectar la evolución de Caja desde la Caja actual con una única curva base y cuatro clases de certeza. | horizonte 30; horizonte 60; horizonte 90 (default) | normal; con mínimo negativo; datos insuficientes; con advertencia de diferencias abiertas de Cuenta | El resumen pasa a lista; el gráfico reduce etiquetas antes que altura y conserva su tabla alternativa. Nunca trunca negativos, nunca pondera por probabilidad y nunca presenta «Caja libre estimada · 30 d» como si fuera «Caja proyectada»: son métricas distintas. |
| `payment-preview` | Operación material | Mostrar el efecto de un Pago antes del commit, reutilizando el patrón material del Cobro. | pago de Gasto; pago de Comisión; pago de obligación impositiva | dinero nuevo saliente; clasificación de CashMovement existente; con anticipo o importe sin imputar; INVALID; STALE | Igual que el Preview de Cobro: el panel pasa a bloque previo al CTA sin perder Allocations ni impacto. Nunca oculta Allocations, importe sin imputar, impacto en compromisos ni el bloque Caja. No incluye retenciones, percepciones, orden de pago ni aprobación multinivel: no existen en el dominio del MVP. |
| `directional-invoice-detail` | Lectura y auditoría · v1.5 | Representar una Invoice emitida y una recibida con la misma arquitectura de detalle canónico, parametrizando vocabulario, contraparte, objeto económico asignado, tratamiento fiscal y acciones correctivas. | direction: OUTBOUND; direction: INBOUND | sin asignar; asignación parcial; asignación completa; con diferencias documentales; corregida; anulada por Command correctivo; sin Document asociado | dirección · contraparte · total documentado · neto asignado · neto sin asignar · IVA · estado documental y de asignación |
| `estimate-confirmed-pair` | Lectura y auditoría · v1.5 | Presentar la estimación y la obligación confirmada de un mismo concepto y período sin que se lean como una sola cifra ni como dos deudas. | sólo estimación; sólo obligación; par con diferencia; estimación reemplazada; no calculable | activa; reemplazada; superada; datos insuficientes | etiqueta de certeza de cada cifra · la relación de reemplazo cuando existe |
| `audit-event-row` | Lectura y auditoría · v1.5 | Representar un AuditEvent material como fila investigable sin exponer UUID como identidad primaria. | scope Financial; scope Security; scope Integrity | ok; fallido; RESULT_UNKNOWN; correctivo; corregido posteriormente; incidencia de integridad | timestamp · acción · objeto/ID humano · actor · impacto |
| `audit-change-detail` | Lectura y auditoría · v1.5 | Reconstruir qué cambió y por qué, con procedencia y correlación, sin sugerir corrección desde la auditoría. | cambio material completo; referencia a versión externa; creación sin before; evento correctivo; acceso/seguridad sin before financiero | ok; fallido; RESULT_UNKNOWN; incidencia | actor · canal · momento · objeto · motivo cuando existe |
| `export-context-summary` | Lectura y auditoría · v1.5 | Declarar en pantalla y dentro del archivo qué se exportó, con qué filtros, por quién y con qué alcance. | previsualización; autorizado; bloqueado por permisos; ExportJob asíncrono | previsualización; autorizado; bloqueado; solicitado; procesando; listo; fallido | filtros aplicados · rango · actor · momento de generación |
| `effective-config-version` | Configuración sensible · v1.4 | Presentar una configuración versionada con vigencias sin editar el pasado ni confundir programada con activa. | parámetro escalar; conjunto admitido; parámetro de estimación | HISTORICAL (dejó de regir al llegar el effective_from de su sucesora); CURRENT; SCHEDULED; SUPERSEDED (reemplazada explícitamente antes o después de regir); CANCELLED (anulada sin llegar a ser efectiva) | A 420 px las versiones se apilan con «hasta» y «desde»; el valor vigente primero y la programada inmediatamente después, nunca en columnas paralelas. Qué rige ahora, desde cuándo cambiará y qué regía antes. |
| `sensitive-change-preview` | Configuración sensible · v1.4 | Declarar un cambio no monetario: qué cambia para los hechos futuros, qué queda intacto en los pasados y qué efecto de seguridad tiene. | configuración con vigencia; acceso con efecto de seguridad | cambio simple; con vigencia futura; step-up requerido; step-up pendiente o caducado; bloqueado por DOMAIN_CONFLICT; bloqueado por PREVALIDATION; sin permiso para decidir | A 420 px el orden es antes → después → vigencia → impacto futuro → impacto pasado → efecto de seguridad → CTA; ningún efecto queda en hover ni en tooltip. Que los hechos confirmados no cambian, que la autoría permanece y el efecto de seguridad cuando existe. |
| `membership-state` | Configuración sensible · v1.4 | Presentar el estado de acceso de un User sin mezclarlo con estados ajenos que se le parecen. | fila de lista; cabecera de detalle | INVITED; ACTIVE; SUSPENDED; DEACTIVATED | A 420 px el estado de acceso y el de la identidad económica se apilan con rótulos distintos, nunca en un badge único. Que el estado de acceso es independiente del estado de la identidad económica y del IdP. |
| `effective-access-summary` | Configuración sensible · v1.4 | Traducir rol, asociación y scope a una lectura comprensible de qué puede y qué no puede hacer una persona. | fila; detalle; comparativo dentro de un Preview | con asociación; sin asociación económica; Seller asociado inactivo; comparativo antes/después | A 420 px la cadena de scope y las dos listas se apilan completas: puede y no puede sobreviven juntas. Lo que la persona no podrá hacer, y que este resumen es presentación y no un formulario. |
| `document-state-pair` | Documentos y Evidence · v1.3 | Presentar los dos ejes independientes de un Document sin colapsarlos en un status único. | fila de worklist; cabecera de detalle | las doce combinaciones de los dos ejes; con incidencia; sin incidencia | A 420 px los dos ejes siguen en la misma tarjeta; nunca se muestra uno solo ni el motivo queda detrás de hover. Los dos ejes simultáneamente y el motivo de la incidencia cuando existe. |
| `document-viewer` | Documentos y Evidence · v1.3 | Contener el Original como ancla inmutable y resolver cada formato sin confundirlo nunca con un derivado. | previewAllowed; downloadAllowed; accessRestricted; derivedPresentation; formatUnavailable | visor disponible; derivado etiquetado; visualizar sin descargar; acceso restringido con motivo; formato no representable | A 420 px conserva altura útil y el rótulo «Original»; los controles de zoom pasan a su propia barra. Que lo mostrado es el Original y no un derivado, y el motivo exacto cuando no se puede mostrar. |
| `provenance-chain` | Documentos y Evidence · v1.3 | Exponer la procedencia de forma progresiva, de la fuente resumida a la inspección forense. | summary; detail; forensic | resumida; detallada; forense; con Evidence contradictoria; con confirmación humana | A 420 px cada eslabón es una tarjeta con tipo, origen y fecha; los niveles profundos abren su propio bloque, no un tooltip. Que existe Evidence contradictoria y qué versión respalda cada valor. |
| `field-evidence-comparison` | Documentos y Evidence · v1.3 | Comparar hasta cuatro procedencias simultáneas del mismo campo sin perder cuál es cada una. | cuatro columnas; tres columnas; dos columnas | completa; sin confirmado; sin interpretación; con contradicción declarada; con abstención | A 420 px cada campo es un bloque y cada procedencia una línea rotulada: las etiquetas semánticas sobreviven al apilado. La columna observada cuando existe, la abstención cuando la hay y la procedencia de cada valor. |
| `interpretation-version` | Documentos y Evidence · v1.3 | Distinguir el rol funcional de cada versión de interpretación de un mismo original. | una sola versión; varias versiones coexistiendo | utilizada históricamente; activa; más reciente; revisada y no adoptada; superseded | A 420 px las versiones se apilan con su rol funcional y las diferencias materiales quedan como lista. Qué versión participó en la decisión histórica y que el hecho confirmado no se ha modificado. |
| `two-sided-cash-impact` | Operación material · v1.2 | Declarar el efecto de un hecho único que produce dos CashMovements reales en dos Cuentas, sin elegir entre mostrar una pata, mostrar un neto o mentir. | dos patas nuevas; una pata reutilizada y una creada; una pata sin observación externa; indeterminado | dos patas nuevas; pata reutilizada; pata sin observación externa; INVALID por Cuenta única; STALE; RESULT_UNKNOWN | A 420 px las tres lecturas se apilan en el orden origen → destino → consolidado; nunca se colapsa el consolidado ni se oculta una pata. Los dos brutos y el consolidado, simultáneamente. |
| `classification-impact` | Operación material · v1.2 | Expresar que la Caja no cambia porque el Movimiento ya existía, y que aun así cambian la clasificación y algunos acumulados. | clasificación nueva; reclasificación; clasificación de historia con contraparte inactiva | clasificación nueva; reclasificación; bloqueada por conciliación; permitida con advertencia | El Movimiento reutilizado y el cambio de clasificación se mantienen juntos en una sola línea de bloque. El Movimiento reutilizado, la clasificación anterior y el acumulado afectado. |
| `commission-adjustment-impact` | Operación material · v1.2 | Mostrar juntas las tres lecturas de un ajuste de comisión: pendiente, Payment histórico intacto y posición a compensar. | pendiente suficiente; pendiente insuficiente; totalmente pagada; derivado de reversión monetaria | pendiente suficiente; pendiente insuficiente; totalmente pagada; derivado de chargeback | Las tres lecturas se apilan conservando el pago histórico marcado como intacto. El Payment histórico, la posición de compensación y que la Caja no cambia hoy. |
| `offset-position` | Operación material · v1.2 | Presentar el importe a recuperar de un Seller cuando un ajuste excede lo pendiente y ya hubo pago, sin convertirlo en una posición consolidada más. | abierta; parcialmente compensada; sin vía de compensación conocida | abierta; parcialmente compensada; Seller inactivo con saldo vigente | Bloque propio, nunca una fila de la tabla de comisiones. Que es derivada, que no es CxC y que su materialización futura tendrá su propio efecto de Caja. |
| `correction-cause-selector` | Operación material · v1.2 | Elegir la causa de dominio antes de capturar, cuando cuatro hechos financieros distintos se disfrazan de la misma petición humana. | cuatro causas de corrección de Cobro; subconjunto por permiso | sin causa elegida; causa elegida; causa no disponible por permiso; ninguna causa aplica | A 420 px las cuatro causas se apilan como tarjetas de 44 px mínimo con su efecto de Caja visible; no se convierte en desplegable. El efecto de Caja de cada causa y la salida a Revisión cuando ninguna aplica. |
| `multi-object-workbench` | Workbench · v1.1 | Trabajar con muchos objetos relacionados en construcción conservando identidad, procedencia, estado y decisión de cada uno, sin convertir la lista en fuente de verdad. | items de lote (#31); dos conjuntos enfrentados (#36); sólo lectura histórica | loading; vacío; con filtro; con selección; en processing; con resultado parcial; sólo lectura | Bajo 768px una fila por tarjeta con identidad, importe y dirección, condición, motivo y decisión; nunca comprime la hoja de columnas. La identidad de la fila, su importe con dirección, su condición y su decisión pendiente. |
| `workbench-summary` | Workbench · v1.1 | Mantener visible el agregado del conjunto mientras se trabaja fila a fila, con drill-down inmediato a las filas que componen cada cifra. | resumen de lote; resumen de conciliación | antes de confirmar; en processing; después del resultado; con condición bloqueante | Rejilla que envuelve por encima del contenido; no se colapsa a un icono. Ninguna cifra desaparece al desplazarse o seleccionar, y las derivadas se identifican como tales. |
| `row-provenance` | Workbench · v1.1 | Declarar de dónde viene cada fila: archivo y línea, captura manual, lote anterior, propuesta del sistema o corrección. | de archivo; de captura manual; de lote previo; de propuesta; de corrección | con referencia externa; sin referencia externa | Línea propia dentro de la tarjeta. El origen del dato y su referencia externa cuando existe. |
| `row-decision` | Workbench · v1.1 | Expresar la decisión de dominio sobre una fila con opciones enumeradas y su consecuencia declarada. | decisión de imputación de item; decisión de grupo de conciliación | sin decidir; decidida; bloqueada por dominio; no ofrecida por identidad fuerte; no ofrecida por permiso | Botones apilados de 44px mínimo. La consecuencia de la decisión y el motivo cuando una opción no se ofrece. |
| `conflict-marker` | Workbench · v1.1 | Distinguir un conflicto de dominio de un fallo técnico, y una semejanza de una identidad. | conflicto de dominio; fallo técnico reintentable; posible duplicado sin identidad fuerte | abierto; derivado a Revisión; reintentable | Marca y motivo siempre juntos. La naturaleza del problema y su destino. |
| `selection-summary` | Workbench · v1.1 | Saber al instante qué se ha seleccionado de cada lado, cuánto suma y qué diferencia hay antes de formar un grupo. | selección vacía; un solo lado; ambos lados | vacía; diferencia cero; con diferencia | Bloque fijo sobre el grupo activo. La diferencia de la selección, incluso cuando es cero, y que es del grupo y no global. |
| `match-group` | Workbench · v1.1 | Representar una unidad de conciliación entre items observados y Movimientos canónicos, con totales, diferencia, estado, procedencia y razones. | 1↔1; 1↔N; N↔1; N↔M | propuesto; confirmado; no cerrable; superseded | Las columnas pasan a bloques conservando ambos lados y la diferencia. La diferencia del grupo y qué lado es observación y qué lado es canónico. |
| `processing-result` | Workbench · v1.1 | Comunicar progreso y resultado cuando el commit no es atómico: unos items ya son verdad financiera y otros no existen todavía. | en curso; parcial; completo con incidencias; completo sin incidencias | en curso; parcial con pendientes; completo con fallos; completo | Lista de cifras con drill-down; el impacto ya confirmado permanece visible. Que el lote no es una transacción única, y el impacto ya confirmado. |
| `chart` | Datos | Mostrar evolución de Caja y composición por certeza. | línea de Forecast 30/60/90; barras de entradas/salidas; composición | normal; datos insuficientes; con zona negativa | Alto mínimo y scroll horizontal antes de reducir la legibilidad. Nunca mezcla confirmado con estimado en una misma serie indistinguible. |

## 17. Accessibility
WCAG 2.2 AA como objetivo. Focus visible; teclado en navegación, tablas, dialogs y relaciones; labels y errores asociados; certainty/status no depende sólo de color; signos monetarios legibles; before/after accesible; charts con significado textual/tabla alternativa; hover nunca es el único acceso a provenance.
## 18. Regression y acceptance
Se preservan regresiones C1–C3 y B1–B4. Categorías: visual regression; semantic regression; permission regression; financial-integrity UX regression; responsive regression. Casos críticos incluyen: RESULT_UNKNOWN sin blind retry; movimientos existentes con Cash no change; transferencias atómicas; documentos/segmentation/provenance; config fiscal versionada; last ACTIVE ADMIN; Invoice documental; Tax estimate→obligation replacement; Audit/export; 420 px.
## 19. Coverage semantics
`A` = suficientemente especificada visualmente para handoff. `B` = necesita variante/patrón adicional. `C` = requiere diseño raíz no resuelto. Estado final: **A 52 · B 0 · C 0**. `A` no significa que todos los contratos técnicos/de dominio de implementación estén cerrados.
## 20. Gaps abiertos y deuda explícita
- `G-1` — Reemplazo con varias estimaciones por período (domain/product). **IMPLEMENTATION-BLOCKING para issues fiscales afectados**
- `G-2` — Identidad estable del concepto fiscal / período (domain/data-model). **IMPLEMENTATION-BLOCKING para issues fiscales afectados**
- `G-3` — Corrección de una TaxObligation confirmada (domain/Command). **IMPLEMENTATION-BLOCKING para issues fiscales afectados**
- `G-4` — Scope exacto del export de Security Audit (security/export policy).
- `G-5` — Retención y TTL del archivo de ExportJob (technical/retention policy).
- `G-6` — Umbral de volumen y estrategia de export grande (performance/export policy).
- `G-7` — Qué AuditEvents llevan before/after completo (AuditEvent storage contract).
- `G-8` — CLOSED: relaciones N:M de Invoice y liquidación relacionada.
- `G-9` — CLOSED: retención de Audit material gobernada por arquitectura; TTL de ExportJob queda en G-5.
## 21. Gaps históricos y supersesión
`CPY-DESIGN-BASELINE v0.1` queda **SUPERSEDED BY v1.0**. Su gap de Auditoría global está CLOSED por `NEW-UX-AUD-001` y B4/#52. Su gap de edición de regla recurrente con ocurrencias futuras persistidas está CLOSED BY B1 mediante versionado/regla futura sin reescribir historia. Los gaps B1 G1–G8, B2 G2-1…G2-7 y B3 G3-1…G3-7 están cerrados por sus bloques frozen.
## 22. Normative vs illustrative
**Normative:** CPY-BASE-01…14, esta baseline v1.0, Design System v1.5, Screen Coverage Matrix v2 / Traceability v1.0 y contratos frozen B1–B4. **Illustrative:** screenshots, fixtures, importes de demo, nombres ficticios y composición concreta cuando no representa regla normativa. Los fixtures visuales nunca se convierten automáticamente en regla.
## 23. Estado final
- 52/52 superficies canónicas.
- 80/80 `SCR-*`.
- 11 contextos non-route.
- `NEW-UX-AUD-001` adicional, fuera del conteo SCR.
- 73 componentes DS activos.
- Coverage `A 52 · B 0 · C 0`.
- B1/B2/B3/B4 FROZEN.
- Open gaps canónicos: G-1…G-7.
- G-1/G-2/G-3 bloquean sólo issues fiscales afectados.

**READY FOR IMPLEMENTATION HANDOFF / MASTER SOURCE CONSOLIDATION.**


---

# PARTE III — DESIGN TRACEABILITY

Representación machine-readable del mapping de diseño. No es fuente de semántica nueva: ante contradicción con el texto normativo, se corrige el YAML.

Contiene 52 superficies, 80/80 contratos `SCR-*`, los 11 contextos non-route, `NEW-UX-AUD-001` como contrato de diseño separado, y por superficie el mapping de componentes, estados, acciones, roles, certeza, semántica financiera, Evidence/History/Audit, responsive `noHide`, accesibilidad, referencias de regresión y de baseline, y los gaps de implementación que la afectan.

```yaml
# CPY-DESIGN-TRACEABILITY v1.0 — representación machine-readable del contrato de diseño.
# No contiene lógica financiera ni sustituye a CPY-DESIGN-BASELINE_v1.0.md.
meta:
  document: "CPY-DESIGN-TRACEABILITY"
  version: "1.0"
  date: "2026-09-19"
  status: "APPROVED · FROZEN FOR IMPLEMENTATION HANDOFF"
  coverage: "A 52 · B 0 · C 0 · FROZEN"
  coverage_matrix: "Screen Coverage Matrix v2"
  design_system: "Design System v1.5 · FROZEN FOR IMPLEMENTATION HANDOFF"
  design_system_components: 73
  baseline_authority: "CPY-BASE-01…13 v0.1 · CPY-BASE-14 v0.2"
  supersedes: "CPY-DESIGN-BASELINE v0.1"
  frozen_blocks:
    - "C1"
    - "C2"
    - "C3"
    - "B1"
    - "B2"
    - "B3"
    - "B4"
  promoted_v1_5:
    - "directional-invoice-detail"
    - "estimate-confirmed-pair"
    - "audit-event-row"
    - "audit-change-detail"
    - "export-context-summary"
  rejected_components:
    - "replacement-reference"
    - "evidence-reference"
    - "logical-unit-nav"
    - "capability-matrix-editable"
  scr_contracts_total: 80
  scr_contracts_covered: 80
  non_route_contexts: 11
  design_contracts:
    - id: "NEW-UX-AUD-001"
      derived_from: "CPY-BASE-12"
      covered_by_surface: 52
      note: "Contrato de diseño adicional. No es un SCR-* y no entra en el conteo de 80."
  deferred_candidates:
    - id: "temporal-series-diff"
      status: "DEFERRED · NON-BLOCKING DESIGN CANDIDATE"
      note: "Validada sólo en #24. No es componente activo de DS v1.5, no figura en open_gaps, no reduce coverage y ninguna superficie actual depende de ella."
  open_gaps:
    - "G-1"
    - "G-2"
    - "G-3"
    - "G-4"
    - "G-5"
    - "G-6"
    - "G-7"
  implementation_blocking_gaps:
    - "G-1"
    - "G-2"
    - "G-3"

non_route_contracts:
  # 11 contextos que participan en las 52 superficies sin contarse como páginas.
  - id: "SCR-GLOBAL-001"
    where: "Shell — presente en las 52 superficies"
    counts_as_surface: false
  - id: "SCR-GLOBAL-002"
    where: "Secondary navigation — módulos y workspaces"
    counts_as_surface: false
  - id: "SCR-GLOBAL-003"
    where: "Patrón de detalle canónico — todas las superficies de detalle"
    counts_as_surface: false
  - id: "SCR-GLOBAL-004"
    where: "Búsqueda global — global bar"
    counts_as_surface: false
  - id: "SCR-GLOBAL-005"
    where: "Captura rápida — global bar"
    counts_as_surface: false
  - id: "SCR-REV-002"
    where: "Review Item, integrado en Revisión (#2)"
    counts_as_surface: false
  - id: "SCR-REV-003"
    where: "Contexto de resolución, integrado en Revisión (#2)"
    counts_as_surface: false
  - id: "SCR-REV-004"
    where: "Estado vacío de Revisión, integrado en Revisión (#2)"
    counts_as_surface: false
  - id: "SCR-CASHADJ-001"
    where: "Ajuste de Caja contextual — Resumen de Caja (#27), Detalle de Cuenta (#29), Detalle de Movimiento (#32)"
    counts_as_surface: false
  - id: "SCR-CONTEXT-001"
    where: "Historial contextual — toda superficie de detalle"
    counts_as_surface: false
  - id: "SCR-CONTEXT-002"
    where: "Evidence contextual — toda superficie de detalle y Command material"
    counts_as_surface: false

surfaces:
  - number: 1
    name: "Inicio / Dashboard"
    module: "Inicio"
    scr:
      - "SCR-HOME-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Panel analítico de posición"
    ds_components:
      - "shell"
      - "page-header"
      - "kpi"
      - "money-value"
      - "certainty"
      - "financial-position"
      - "forecast-block"
      - "chart"
      - "alert"
      - "insufficient-data"
      - "loading"
      - "review-indicator"
    variants: "jerarquía Caja → Forecast → Ciclo comercial → Gastos → Comisiones/Impuestos/Socios → Atención operativa; selector local de actividad (mes actual default, mes anterior, últimos 30 días, año, personalizado)"
    states:
      - "loading"
      - "$0"
      - "sin actividad"
      - "sin datos suficientes"
      - "no calculable con subtotal"
      - "parcial"
      - "stale"
    actions:
      - "drill-down y navegación contextual · sin acciones materiales"
    roles: "cifras de Caja global sólo para roles con scope financiero; Vendedor no ve Caja ni cuentas"
    certainty:
      - "FC-1"
      - "FC-2"
      - "FC-3"
      - "FC-4"
    financial_semantics: "El selector local de actividad no altera Caja actual, comprometida, libre, CxC/CxP ni el punto inicial del Forecast"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Rejilla 4→2→1; ninguna métrica se elimina; el Forecast conserva su tabla alternativa"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 1"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 2
    name: "Revisión"
    module: "Revisión"
    scr:
      - "SCR-REV-001"
      - "SCR-REV-002"
      - "SCR-REV-003"
      - "SCR-REV-004"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Work queue + contexto de resolución"
    ds_components:
      - "review-queue"
      - "review-context"
      - "candidate-comparison"
      - "presence"
      - "evidence"
      - "impact-block"
      - "alert"
      - "empty"
      - "no-results"
    variants: "todas / por familia (Dinero y cuentas, Conciliación, Documentos e IA, Planificación); resolución simple / handoff material / bloqueada por permiso"
    states:
      - "vacía"
      - "filtrada sin resultados"
      - "presencia concurrente"
      - "stale al revalidar"
      - "sin permiso de resolución"
      - "result unknown escalado"
    actions:
      - "drill-down y navegación contextual · sin acciones materiales"
    roles: "cuenta pendientes visibles en scope; acciones materiales según rol"
    certainty:
      - "PROPUESTO (AI Proposal, requiere confirmación humana)"
    financial_semantics: "Validado en Pilot 6"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Cola y contexto en una columna; nunca se pierden prioridad, familia, qué falta, impacto, acciones ni su bloqueo"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 2"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 3
    name: "Resumen de Ventas"
    module: "Ventas"
    scr:
      - "SCR-SAL-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Panel analítico de módulo"
    ds_components:
      - "page-header"
      - "secondary-nav"
      - "kpi"
      - "money-value"
      - "certainty"
      - "chart"
      - "worklist"
      - "insufficient-data"
    variants: "período del selector local de actividad; vendido neto, facturado, pendiente de facturar, cobros, CxC, CxC vencida"
    states:
      - "loading"
      - "sin actividad"
      - "$0"
      - "sin datos suficientes"
    actions:
      - "drill-down y navegación contextual · sin acciones materiales"
    roles: "Vendedor ve sólo su scope"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Sin semántica financiera propia más allá de la lectura de hechos confirmados."
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "KPI a lista; el gráfico conserva tabla alternativa"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 3"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 4
    name: "Ventas"
    module: "Ventas"
    scr:
      - "SCR-SAL-002"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular"
    ds_components:
      - "worklist"
      - "filters"
      - "group-header"
      - "status-badges"
      - "money-value"
      - "empty"
      - "no-results"
      - "loading"
    variants: "todas / por estado de facturación / por vendedor; orden por fecha económica, importe o cliente"
    states:
      - "empty"
      - "no results"
      - "parcial"
      - "no calculable"
      - "sin permiso"
    actions:
      - "Nueva Venta… (deriva a #5)"
    roles: "Vendedor: sólo sus Ventas"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Sin orden por urgencia: no es worklist de cobro"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Fila a tarjeta con identidad, total vigente, estados y acceso al detalle"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 4"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 5
    name: "Nueva Venta"
    module: "Ventas"
    scr:
      - "SCR-SAL-003"
    surface_type: "route · command material"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Command material (hecho económico)"
    ds_components:
      - "form-material"
      - "money-input"
      - "date-input"
      - "entity-selector"
      - "financial-preview"
      - "impact-block"
      - "evidence"
      - "processing"
      - "recoverable-error"
      - "stale"
      - "success"
    variants: "con o sin Factura inline; con Evidence; cliente existente o creación inline"
    states:
      - "INVALID"
      - "STALE"
      - "processing"
      - "success"
      - "error recuperable"
    actions:
      - "Confirmar Venta"
    roles: "Vendedor puede crear en su scope; el vendedor asignado condiciona la comisión"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Preview muestra CxC +importe y «Caja: sin cambio»: una Venta no mueve Caja"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Una columna con Preview previo al CTA; nunca se pierde el impacto"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 5"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 6
    name: "Detalle de Venta"
    module: "Ventas"
    scr:
      - "SCR-SAL-004"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero"
    ds_components:
      - "page-header"
      - "breadcrumb"
      - "back-to-origin"
      - "status-badges"
      - "original-adjust-current"
      - "financial-position"
      - "relationship-nav"
      - "evidence"
      - "audit-timeline"
      - "alert"
    variants: "pestañas resumen / facturación / cobros / documentos / historial"
    states:
      - "con incidencia"
      - "sin facturar"
      - "parcial"
      - "no calculable"
      - "sin permiso"
    actions:
      - "Registrar cobro…"
      - "Registrar ajuste…"
      - "Emitir Factura…"
      - "Actualizar fecha esperada…"
    roles: "Vendedor ve su Venta y los importes necesarios; reparto ajeno sin revelar identidades"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Validado en Pilot 4"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Matriz a bloques y pestañas a acordeón con contador; nunca se pierden ejes de estado, original/ajuste/vigente ni saldo"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 6"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 7
    name: "Cuentas por cobrar"
    module: "Ventas"
    scr:
      - "SCR-REC-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Worklist densa"
    ds_components:
      - "worklist"
      - "filters"
      - "group-header"
      - "status-badges"
      - "money-value"
      - "financial-position"
      - "insufficient-data"
      - "empty"
      - "no-results"
    variants: "agrupada por urgencia / plana; saldo a favor separado"
    states:
      - "vencidas"
      - "vence hoy"
      - "próximas"
      - "sin fecha"
      - "no calculable"
      - "no results"
      - "empty"
    actions:
      - "Registrar cobro…"
      - "Definir/cambiar fecha esperada…"
      - "Aplicar saldo a favor…"
    roles: "Vendedor: sólo su cartera"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Validado en Pilot 3"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Identidad, saldo, fecha crítica, estados y acción sobreviven a 420px"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 7"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 8
    name: "Facturas emitidas"
    module: "Ventas"
    scr:
      - "SCR-INV-SAL-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular"
    ds_components:
      - "worklist"
      - "filters"
      - "status-badges"
      - "money-value"
      - "relationship-nav"
      - "empty"
      - "no-results"
    variants: "por estado de imputación; por período de emisión"
    states:
      - "sin imputar"
      - "parcialmente imputada"
      - "empty"
      - "no results"
    actions:
      - "Emitir Factura… (desde Venta)"
    roles: "Vendedor: facturas de sus Ventas"
    certainty:
      - "PROPUESTO (AI Proposal, requiere confirmación humana)"
    financial_semantics: "Importe del documento e importe imputado en columnas separadas"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Fila a tarjeta con número, importe, cliente y acceso al detalle"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 8"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 9
    name: "Detalle canónico de Factura"
    module: "Ventas / Gastos"
    scr:
      - "SCR-INV-SAL-002"
      - "SCR-INV-EXP-002"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero (documento)"
    ds_components:
      - "page-header"
      - "breadcrumb"
      - "back-to-origin"
      - "relationship-nav"
      - "financial-position"
      - "evidence"
      - "audit-timeline"
      - "status-badges"
    variants: "dirección emitida / recibida"
    states:
      - "sin imputar"
      - "parcial"
      - "con nota de crédito"
      - "con incidencia"
    actions:
      - "Imputar a Venta/Gasto…"
      - "Registrar nota de crédito…"
    roles: "según dirección y scope del objeto relacionado"
    certainty:
      - "PROPUESTO (AI Proposal, requiere confirmación humana)"
    financial_semantics: "Una sola superficie parametrizada, no dos detalles distintos"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Relaciones a lista conservando importe del documento vs imputado"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 9"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 10
    name: "Cobros"
    module: "Ventas"
    scr:
      - "SCR-COL-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular"
    ds_components:
      - "worklist"
      - "filters"
      - "money-value"
      - "relationship-nav"
      - "status-badges"
      - "empty"
      - "no-results"
    variants: "por Cuenta, por período, con importe sin imputar"
    states:
      - "con remanente pendiente"
      - "con saldo a favor"
      - "revertido"
      - "empty"
    actions:
      - "Registrar cobro… (deriva a #11)"
    roles: "requiere scope financiero; Vendedor ve los cobros aplicados a sus Ventas"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Sin semántica financiera propia más allá de la lectura de hechos confirmados."
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Fila a tarjeta con importe, fecha efectiva, Cuenta y acceso al detalle"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 10"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 11
    name: "Registrar Cobro"
    module: "Ventas"
    scr:
      - "SCR-COL-002"
    surface_type: "route · command material"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Command material"
    ds_components:
      - "form-material"
      - "money-input"
      - "date-input"
      - "entity-selector"
      - "allocation-editor"
      - "financial-preview"
      - "impact-block"
      - "modal-drawer"
      - "processing"
      - "recoverable-error"
      - "stale"
      - "result-unknown"
      - "success"
    variants: "cobro nuevo / movimiento existente; remanente pendiente vs saldo a favor"
    states:
      - "INVALID"
      - "STALE"
      - "processing"
      - "success"
      - "error recuperable"
      - "RESULT_UNKNOWN"
    actions:
      - "Confirmar cobro"
    roles: "requiere permiso de registro de cobros"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Validado en Pilot 5"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Allocations, Preview, impacto y confirmación sobreviven a 420px"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 11"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 12
    name: "Detalle de Cobro"
    module: "Ventas"
    scr:
      - "SCR-COL-003"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero + acciones de corrección"
    ds_components:
      - "page-header"
      - "relationship-nav"
      - "allocation-editor"
      - "before-after"
      - "financial-preview"
      - "impact-block"
      - "evidence"
      - "audit-timeline"
    variants: "cobro íntegro / con remanente / revertido total o parcial"
    states:
      - "con reversión"
      - "con corrección de imputación"
      - "con duplicado superseded"
      - "sin permiso"
    actions:
      - "Corregir imputación…"
      - "Corregir/revertir cobro…"
      - "Refund…"
    roles: "corrección y reversión requieren Administrador"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "El contrato está cerrado; falta su expresión visual"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Allocations y reversiones a bloques; nunca se pierde el par original/vigente"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 12"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 13
    name: "Clientes"
    module: "Ventas"
    scr:
      - "SCR-CUST-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular"
    ds_components:
      - "worklist"
      - "filters"
      - "money-value"
      - "status-badges"
      - "empty"
      - "no-results"
    variants: "por CxC, por saldo a favor, por antigüedad de deuda"
    states:
      - "con CxC vencida"
      - "con saldo a favor"
      - "sin actividad"
    actions:
      - "Nuevo Cliente… (creación inline permitida desde otras superficies)"
    roles: "Vendedor: sus clientes"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "El saldo a favor nunca se netea contra la CxC del cliente"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Fila a tarjeta con nombre, CxC y saldo a favor separado"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 13"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 14
    name: "Detalle de Cliente"
    module: "Ventas"
    scr:
      - "SCR-CUST-002"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero (contraparte)"
    ds_components:
      - "page-header"
      - "financial-position"
      - "relationship-nav"
      - "worklist"
      - "evidence"
      - "audit-timeline"
      - "money-value"
    variants: "pestañas Ventas / Facturas / Cobros / Saldo a favor"
    states:
      - "con CxC vencida"
      - "con saldo a favor disponible"
      - "sin actividad"
      - "no calculable"
    actions:
      - "Registrar cobro…"
      - "Aplicar saldo a favor…"
    roles: "Vendedor: sólo si el cliente está en su scope"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "«Aplicar saldo a favor» elige aquí la Venta destino"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Pestañas a acordeón con contador; CxC y saldo a favor nunca se suman"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 14"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 15
    name: "Resumen de Gastos"
    module: "Gastos"
    scr:
      - "SCR-EXP-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Panel analítico de módulo"
    ds_components:
      - "page-header"
      - "secondary-nav"
      - "kpi"
      - "money-value"
      - "certainty"
      - "chart"
      - "worklist"
      - "insufficient-data"
    variants: "gasto económico, pagos, CxP, CxP vencida, próximos pagos"
    states:
      - "loading"
      - "sin actividad"
      - "$0"
      - "sin datos suficientes"
    actions:
      - "drill-down y navegación contextual · sin acciones materiales"
    roles: "requiere scope de gastos"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Sin semántica financiera propia más allá de la lectura de hechos confirmados."
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "KPI a lista; gráfico con tabla alternativa"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 15"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 16
    name: "Gastos"
    module: "Gastos"
    scr:
      - "SCR-EXP-002"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular"
    ds_components:
      - "worklist"
      - "filters"
      - "group-header"
      - "status-badges"
      - "money-value"
      - "empty"
      - "no-results"
    variants: "por categoría, por proveedor, por estado de comprobante y de pago"
    states:
      - "sin comprobante"
      - "sin pagar"
      - "parcial"
      - "empty"
      - "no results"
    actions:
      - "Nuevo Gasto… (deriva a #17)"
    roles: "requiere scope de gastos"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Gasto/obligación ≠ comprobante ≠ Pago, como en ingresos"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Fila a tarjeta con proveedor, importe, estados y acceso al detalle"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 16"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 17
    name: "Nuevo Gasto"
    module: "Gastos"
    scr:
      - "SCR-EXP-003"
    surface_type: "route · command material"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Command material (obligación)"
    ds_components:
      - "form-material"
      - "money-input"
      - "date-input"
      - "entity-selector"
      - "financial-preview"
      - "impact-block"
      - "evidence"
      - "processing"
      - "stale"
      - "success"
    variants: "con comprobante inline; proveedor existente o creación inline; recurrente (enlaza a #24)"
    states:
      - "INVALID"
      - "STALE"
      - "processing"
      - "success"
      - "error recuperable"
    actions:
      - "Confirmar Gasto"
    roles: "requiere permiso de registro de gastos"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Preview: CxP +importe, compromisos +importe, «Caja: sin cambio»"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Una columna con Preview previo al CTA"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 17"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 18
    name: "Detalle de Gasto"
    module: "Gastos"
    scr:
      - "SCR-EXP-004"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero"
    ds_components:
      - "page-header"
      - "status-badges"
      - "original-adjust-current"
      - "financial-position"
      - "relationship-nav"
      - "evidence"
      - "audit-timeline"
      - "alert"
    variants: "pestañas resumen / comprobantes / pagos / documentos / historial"
    states:
      - "sin comprobante"
      - "parcial"
      - "vencido"
      - "con incidencia"
      - "no calculable"
    actions:
      - "Registrar pago…"
      - "Registrar ajuste…"
      - "Actualizar fecha esperada de pago…"
    roles: "requiere scope de gastos"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Espejo simétrico de Pilot 4"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Igual que Detalle de Venta"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 18"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 19
    name: "Cuentas por pagar"
    module: "Gastos"
    scr:
      - "SCR-PAYABLE-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Worklist densa"
    ds_components:
      - "worklist"
      - "filters"
      - "group-header"
      - "status-badges"
      - "money-value"
      - "insufficient-data"
      - "empty"
      - "no-results"
    variants: "agrupada por urgencia / plana; anticipos a proveedores separados"
    states:
      - "vencidas"
      - "vence hoy"
      - "próximas"
      - "sin fecha"
      - "no calculable"
    actions:
      - "Registrar pago…"
      - "Definir fecha esperada de pago…"
      - "Aplicar anticipo…"
    roles: "requiere scope de gastos y pagos"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Reutiliza íntegramente el patrón validado en Pilot 3"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Identidad, saldo, fecha crítica, estados y acción a 420px"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 19"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 20
    name: "Facturas recibidas"
    module: "Gastos"
    scr:
      - "SCR-INV-EXP-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular"
    ds_components:
      - "worklist"
      - "filters"
      - "status-badges"
      - "money-value"
      - "relationship-nav"
      - "evidence"
      - "empty"
      - "no-results"
    variants: "por estado de imputación y de pago; con o sin Evidence"
    states:
      - "sin imputar"
      - "parcial"
      - "sin Evidence"
      - "con propuesta de IA"
    actions:
      - "Imputar a Gasto…"
    roles: "requiere scope de gastos"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "El detalle canónico es #9 en dirección recibida"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Fila a tarjeta con proveedor, número, importe y acceso al detalle"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 20"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 21
    name: "Pagos"
    module: "Gastos"
    scr:
      - "SCR-PAY-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular"
    ds_components:
      - "worklist"
      - "filters"
      - "money-value"
      - "relationship-nav"
      - "status-badges"
      - "empty"
      - "no-results"
    variants: "por Cuenta, por beneficiario, por tipo de obligación (Gasto, Comisión, Impuesto)"
    states:
      - "con anticipo"
      - "con importe sin imputar"
      - "revertido"
      - "empty"
    actions:
      - "Registrar pago… (deriva a #22)"
    roles: "requiere scope financiero"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Un único Pago canónico para las tres familias de obligación"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Fila a tarjeta con importe, fecha efectiva y Cuenta"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 21"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 22
    name: "Registrar Pago"
    module: "Gastos"
    scr:
      - "SCR-PAY-002"
    surface_type: "route · command material"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Command material"
    ds_components:
      - "payment-preview"
      - "form-material"
      - "money-input"
      - "date-input"
      - "entity-selector"
      - "allocation-editor"
      - "impact-block"
      - "modal-drawer"
      - "processing"
      - "stale"
      - "result-unknown"
      - "success"
    variants: "pago de Gasto / de Comisión / de obligación impositiva; dinero nuevo saliente o clasificación de movimiento existente; con anticipo"
    states:
      - "INVALID"
      - "STALE"
      - "processing"
      - "success"
      - "error recuperable"
      - "RESULT_UNKNOWN"
    actions:
      - "Confirmar pago"
    roles: "requiere permiso de pagos"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "No incluye retenciones, percepciones, orden de pago ni aprobación multinivel"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Allocations, impacto en compromisos, impacto en Caja y confirmación sobreviven a 420px"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 22"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 23
    name: "Detalle de Pago"
    module: "Gastos"
    scr:
      - "SCR-PAY-003"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero"
    ds_components:
      - "page-header"
      - "relationship-nav"
      - "allocation-editor"
      - "before-after"
      - "impact-block"
      - "evidence"
      - "audit-timeline"
    variants: "pago íntegro / con anticipo / revertido"
    states:
      - "con reversión"
      - "con corrección de imputación"
      - "sin permiso"
    actions:
      - "Corregir imputación…"
      - "Revertir pago…"
    roles: "corrección y reversión requieren Administrador"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Hereda las variantes de corrección definidas en #12"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Allocations a bloques conservando saldos previos y posteriores"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 23"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 24
    name: "Recurrentes · Reglas / Ocurrencias"
    module: "Gastos"
    scr:
      - "SCR-RECUR-001"
      - "SCR-RECUR-002"
      - "SCR-SET-007"
    surface_type: "workspace"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Workspace de reglas temporales (nuevo)"
    ds_components:
      - "secondary-nav"
      - "worklist"
      - "form-material"
      - "date-input"
      - "money-input"
      - "entity-selector"
      - "financial-preview"
      - "impact-block"
      - "alert"
      - "empty"
    variants: "subvistas Reglas / Ocurrencias; regla activa o inactiva con versiones; ocurrencia prevista, materializada, omitida o requiere revisión"
    states:
      - "regla sin ocurrencias"
      - "ocurrencia vencida en requiere revisión"
      - "regla con versión nueva vigente"
      - "regla desactivada con previstas fuera de proyección"
      - "insufficient data"
    actions:
      - "Crear/editar regla…"
      - "Materializar ocurrencia…"
      - "Omitir ocurrencia…"
    roles: "requiere scope de gastos; la regla afecta compromisos y Forecast"
    certainty:
      - "PROPUESTO (AI Proposal, requiere confirmación humana)"
    financial_semantics: "SCR-SET-007 es entrada desde Configuración, no otra página. Editar o desactivar nunca reescribe materializadas, omitidas, las que ya están en requiere revisión ni Expenses confirmados. El scheduler genera; las acciones humanas son crear/editar, materializar y omitir"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "La serie de ocurrencias a lista conservando fecha prevista, importe esperado, estado y la versión de regla que la originó"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 24"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 25
    name: "Proveedores"
    module: "Gastos"
    scr:
      - "SCR-SUP-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular"
    ds_components:
      - "worklist"
      - "filters"
      - "money-value"
      - "status-badges"
      - "empty"
      - "no-results"
    variants: "por CxP, por anticipos, por categoría de gasto"
    states:
      - "con CxP vencida"
      - "con anticipo disponible"
      - "sin actividad"
    actions:
      - "Nuevo Proveedor…"
    roles: "requiere scope de gastos"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Espejo de Clientes"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Fila a tarjeta con nombre, CxP y anticipo separado"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 25"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 26
    name: "Detalle de Proveedor"
    module: "Gastos"
    scr:
      - "SCR-SUP-002"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero (contraparte)"
    ds_components:
      - "page-header"
      - "financial-position"
      - "relationship-nav"
      - "worklist"
      - "evidence"
      - "audit-timeline"
    variants: "pestañas Gastos / Facturas / Pagos / Anticipos"
    states:
      - "con CxP vencida"
      - "con anticipo"
      - "sin actividad"
      - "no calculable"
    actions:
      - "Registrar pago…"
      - "Aplicar anticipo…"
    roles: "requiere scope de gastos"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Sin semántica financiera propia más allá de la lectura de hechos confirmados."
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Pestañas a acordeón; CxP y anticipos nunca se netean"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 26"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 27
    name: "Resumen de Caja"
    module: "Caja"
    scr:
      - "SCR-CASH-001"
      - "SCR-CASHADJ-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Panel analítico de posición"
    ds_components:
      - "kpi"
      - "money-value"
      - "certainty"
      - "financial-position"
      - "chart"
      - "worklist"
      - "alert"
      - "insufficient-data"
    variants: "Caja actual, comprometida confirmada, libre confirmada, libre estimada 30 d; composición por Cuenta"
    states:
      - "loading"
      - "$0"
      - "sin actividad"
      - "sin datos suficientes"
      - "con diferencias abiertas de Cuenta"
    actions:
      - "Ajustar Caja… (ajuste contextual con Preview)"
    roles: "sólo roles con scope financiero"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "«Caja libre estimada · 30 d» nunca se presenta como «Caja proyectada»"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Composición por Cuenta a lista; ninguna métrica desaparece"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 27"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 28
    name: "Cuentas financieras"
    module: "Caja"
    scr:
      - "SCR-ACC-001"
      - "SCR-SET-005"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular"
    ds_components:
      - "worklist"
      - "money-value"
      - "certainty"
      - "status-badges"
      - "alert"
      - "empty"
    variants: "por tipo de cuenta; con diferencia abierta"
    states:
      - "saldo confirmado"
      - "con diferencia abierta"
      - "sin movimientos"
      - "no calculable"
    actions:
      - "Nueva Cuenta…"
      - "Ajustar Caja…"
    roles: "sólo scope financiero; Vendedor no accede"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "SCR-SET-005 enlaza aquí; no crea otra página"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Fila a tarjeta con cuenta, saldo confirmado y diferencia"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 28"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 29
    name: "Detalle de Cuenta"
    module: "Caja"
    scr:
      - "SCR-ACC-002"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero"
    ds_components:
      - "page-header"
      - "financial-position"
      - "worklist"
      - "chart"
      - "alert"
      - "audit-timeline"
      - "evidence"
    variants: "pestañas Movimientos / Conciliación / Historial"
    states:
      - "con diferencia abierta"
      - "sin movimientos"
      - "no calculable"
      - "stale"
    actions:
      - "Ajustar Caja…"
      - "Conciliar Cuenta… (deriva a #36)"
      - "Registrar transferencia…"
    roles: "sólo scope financiero"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Sin semántica financiera propia más allá de la lectura de hechos confirmados."
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Movimientos a tarjetas conservando importe, fecha efectiva y estado de conciliación"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 29"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 30
    name: "Movimientos"
    module: "Caja"
    scr:
      - "SCR-CASHMOV-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Worklist densa"
    ds_components:
      - "worklist"
      - "filters"
      - "group-header"
      - "status-badges"
      - "money-value"
      - "certainty"
      - "empty"
      - "no-results"
    variants: "todos / sin identificar / sin conciliar; por Cuenta y período"
    states:
      - "sin identificar"
      - "con propuesta de IA"
      - "conciliado"
      - "con incidencia"
      - "no results"
    actions:
      - "Registrar cobro con este movimiento…"
      - "Registrar pago con este movimiento…"
      - "Clasificar…"
    roles: "sólo scope financiero"
    certainty:
      - "PROPUESTO (AI Proposal, requiere confirmación humana)"
    financial_semantics: "Los movimientos sin identificar alimentan Revisión, familia Dinero y cuentas"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Identidad, importe con dirección, fecha efectiva, estado y acción a 420px"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 30"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 31
    name: "Importar Movimientos"
    module: "Caja"
    scr:
      - "SCR-CASHMOV-002"
    surface_type: "route · command material"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Multi-object financial workbench (nuevo)"
    ds_components:
      - "form-material"
      - "evidence"
      - "worklist"
      - "candidate-comparison"
      - "financial-preview"
      - "impact-block"
      - "processing"
      - "recoverable-error"
      - "stale"
      - "success"
      - "insufficient-data"
    variants: "archivo de extracto / pegado; por Cuenta destino; ImportBatch nuevo o reanudado"
    states:
      - "loading"
      - "validación por fila"
      - "ya importadas por identidad fuerte"
      - "potenciales duplicados"
      - "conflictos"
      - "inválidas"
      - "processing por chunks"
      - "resultado parcial"
      - "error recuperable"
      - "reanudación"
    actions:
      - "Confirmar importación"
    roles: "sólo scope financiero"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Arquitectura ImportBatch → ImportItem con procesamiento idempotente en chunks: no se presenta como transacción ACID all-or-nothing. El retry reutiliza la identidad del batch y del item y no duplica CashMovements"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "La revisión por fila a tarjetas conservando importe, fecha, dirección, resultado y decisión de cada fila; el impacto agregado permanece fijo"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 31"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 32
    name: "Detalle de Movimiento"
    module: "Caja"
    scr:
      - "SCR-CASHMOV-003"
      - "SCR-CASHADJ-001"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero"
    ds_components:
      - "page-header"
      - "relationship-nav"
      - "financial-position"
      - "evidence"
      - "audit-timeline"
      - "alert"
      - "before-after"
    variants: "identificado / sin identificar / conciliado / ajuste"
    states:
      - "sin identificar"
      - "con propuesta de IA"
      - "con incidencia"
      - "revertido"
    actions:
      - "Clasificar…"
      - "Corregir imputación…"
      - "Ajustar Caja…"
    roles: "sólo scope financiero"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Único objeto que mueve Caja: su identidad no se fusiona con Cobro ni Pago"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Relaciones a lista conservando qué Cobro o Pago lo utiliza"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 32"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 33
    name: "Transferencias"
    module: "Caja"
    scr:
      - "SCR-TRF-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular"
    ds_components:
      - "worklist"
      - "filters"
      - "money-value"
      - "relationship-nav"
      - "status-badges"
      - "empty"
      - "no-results"
    variants: "por par de cuentas, por período"
    states:
      - "pendiente de conciliar"
      - "conciliada"
      - "revertida"
      - "empty"
    actions:
      - "Registrar transferencia… (deriva a #34)"
    roles: "sólo scope financiero"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Sin semántica financiera propia más allá de la lectura de hechos confirmados."
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Fila a tarjeta con origen, destino, importe y fecha efectiva"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 33"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 34
    name: "Registrar Transferencia"
    module: "Caja"
    scr:
      - "SCR-TRF-002"
    surface_type: "route · command material"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Command material"
    ds_components:
      - "form-material"
      - "money-input"
      - "date-input"
      - "entity-selector"
      - "financial-preview"
      - "impact-block"
      - "modal-drawer"
      - "processing"
      - "stale"
      - "result-unknown"
      - "success"
    variants: "dinero nuevo en dos cuentas / clasificación de dos movimientos existentes"
    states:
      - "INVALID"
      - "STALE"
      - "processing"
      - "success"
      - "RESULT_UNKNOWN"
    actions:
      - "Confirmar transferencia"
    roles: "sólo scope financiero"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "El neto de Caja es cero pero cada Cuenta sí cambia: no puede leerse como «sin cambio» a secas"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Ambos lados del impacto y la confirmación sobreviven a 420px"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 34"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 35
    name: "Detalle de Transferencia"
    module: "Caja"
    scr:
      - "SCR-TRF-003"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero"
    ds_components:
      - "page-header"
      - "relationship-nav"
      - "financial-position"
      - "evidence"
      - "audit-timeline"
      - "before-after"
    variants: "con ambos movimientos / con un movimiento pendiente"
    states:
      - "pendiente de conciliar"
      - "revertida"
      - "con incidencia"
    actions:
      - "Corregir…"
      - "Revertir transferencia…"
    roles: "reversión requiere Administrador"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Hereda la variante de doble lado de #34"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Los dos movimientos a bloques conservando su identidad"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 35"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 36
    name: "Conciliación de Cuenta"
    module: "Caja"
    scr:
      - "SCR-ACCREC-001"
    surface_type: "route · command material"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Multi-object financial workbench (nuevo)"
    ds_components:
      - "worklist"
      - "candidate-comparison"
      - "filters"
      - "money-value"
      - "financial-preview"
      - "impact-block"
      - "alert"
      - "insufficient-data"
      - "processing"
      - "stale"
      - "success"
    variants: "por Cuenta y corte; matches 1:1 y n:m; duplicados, omisiones, reversos y Movimientos pendientes"
    states:
      - "sin conciliar"
      - "candidatos propuestos"
      - "duplicado"
      - "omisión"
      - "reverso"
      - "movimiento pendiente"
      - "diferencia sin explicar"
      - "no calculable"
      - "stale"
      - "processing"
    actions:
      - "Confirmar conciliación hasta [fecha]…"
      - "Registrar ajuste de Caja… (Command contextual privilegiado)"
    roles: "sólo scope financiero; el ajuste de Caja es privilegiado"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "No existe «cerrar período con diferencia»: una diferencia sin explicación no se convierte en conciliada por confirmación. Si es real y no se explica por faltantes, duplicados o reversos, se deriva a «Registrar ajuste de Caja…», que es un hecho separado. La igualdad de saldo tampoco basta: los Movimientos deben quedar trazados"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "El emparejamiento a lista de parejas conservando ambos lados, el saldo calculado, el observado, la diferencia y la decisión"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 36"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 37
    name: "Forecast · Proyección / Entradas / Salidas / Sin fecha"
    module: "Forecast"
    scr:
      - "SCR-FC-001"
      - "SCR-FC-002"
      - "SCR-FC-003"
      - "SCR-FC-004"
    surface_type: "workspace"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Forecast workspace (nuevo)"
    ds_components:
      - "forecast-block"
      - "chart"
      - "kpi"
      - "money-value"
      - "certainty"
      - "worklist"
      - "filters"
      - "alert"
      - "insufficient-data"
      - "empty"
    variants: "subvistas Proyección / Entradas / Salidas / Sin fecha; horizontes 30 / 60 / 90 (90 default); clases FC-1 a FC-4"
    states:
      - "mínimo proyectado negativo"
      - "primera fecha negativa"
      - "sin datos suficientes"
      - "elementos confirmados fuera de curva"
      - "advertencia por diferencias abiertas de Cuenta"
      - "expectativas stale"
    actions:
      - "drill-down y navegación contextual · sin acciones materiales"
    roles: "sólo scope financiero"
    certainty:
      - "FC-1"
      - "FC-2"
      - "FC-3"
      - "FC-4"
    financial_semantics: "No se pondera por probabilidades ni se mezcla con «Caja libre estimada · 30 d»"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "El gráfico reduce etiquetas antes que altura y conserva tabla alternativa; el resumen por horizonte nunca se recorta"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 37"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 38
    name: "Comisiones · Resumen / Pendientes / Pagadas / Por vendedor / Ajustes"
    module: "Comisiones"
    scr:
      - "SCR-COM-001"
      - "SCR-COM-002"
      - "SCR-COM-003"
      - "SCR-COM-004"
      - "SCR-COM-006"
    surface_type: "workspace"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Workspace tabular con panel analítico"
    ds_components:
      - "secondary-nav"
      - "kpi"
      - "worklist"
      - "filters"
      - "money-value"
      - "certainty"
      - "before-after"
      - "status-badges"
      - "empty"
      - "no-results"
    variants: "cinco subvistas; agrupación por vendedor o por período"
    states:
      - "generada pendiente de pago"
      - "pagada"
      - "con ajuste"
      - "ajuste negativo"
      - "sin actividad"
      - "no calculable"
    actions:
      - "Registrar pago de comisión… (usa #22)"
      - "Registrar ajuste de comisión…"
    roles: "Vendedor ve sólo sus comisiones; los ajustes requieren Administrador"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Era uno de los puntos abiertos señalados en Pilot 5"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Subvistas a selector; identidad, importe y estado de pago siempre presentes"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 38"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 39
    name: "Detalle de Comisión"
    module: "Comisiones"
    scr:
      - "SCR-COM-005"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero"
    ds_components:
      - "page-header"
      - "relationship-nav"
      - "financial-position"
      - "before-after"
      - "money-value"
      - "certainty"
      - "audit-timeline"
      - "evidence"
    variants: "generada / pagada / ajustada"
    states:
      - "con ajuste"
      - "con reversión de origen"
      - "pendiente de pago"
    actions:
      - "Registrar pago…"
      - "Registrar ajuste…"
    roles: "Vendedor: sólo la suya"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Fórmula acumulativa ya validada en Pilot 5"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "El desglose por Venta a bloques conservando bruto aplicado, neto reconocido y porcentaje congelado"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 39"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 40
    name: "Impuestos · Resumen / Estimaciones / Obligaciones / Pagos"
    module: "Impuestos"
    scr:
      - "SCR-TAX-001"
      - "SCR-TAX-002"
      - "SCR-TAX-003"
      - "SCR-TAX-005"
    surface_type: "workspace"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Workspace tabular con panel analítico"
    ds_components:
      - "secondary-nav"
      - "kpi"
      - "worklist"
      - "filters"
      - "money-value"
      - "certainty"
      - "status-badges"
      - "alert"
      - "insufficient-data"
      - "empty"
    variants: "cuatro subvistas; por impuesto y por período fiscal"
    states:
      - "estimado"
      - "confirmado"
      - "vencido"
      - "pagado parcialmente"
      - "sin datos suficientes"
    actions:
      - "Confirmar obligación…"
      - "Registrar pago… (usa #22)"
    roles: "requiere scope fiscal"
    certainty:
      - "ESTIMADO (TaxEstimate)"
      - "CONFIRMADO (TaxObligation)"
    financial_semantics: "Impuestos debe separar siempre estimado de confirmado"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Subvistas a selector; estimado y confirmado nunca se suman en una sola cifra"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 40"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps:
      - "G-1"
      - "G-2"
      - "G-3"
  - number: 41
    name: "Detalle de Obligación fiscal"
    module: "Impuestos"
    scr:
      - "SCR-TAX-004"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero"
    ds_components:
      - "page-header"
      - "financial-position"
      - "original-adjust-current"
      - "relationship-nav"
      - "evidence"
      - "audit-timeline"
      - "money-value"
      - "certainty"
    variants: "estimada / confirmada / pagada"
    states:
      - "vencida"
      - "parcialmente pagada"
      - "con ajuste"
      - "con incidencia"
    actions:
      - "Confirmar obligación…"
      - "Registrar pago…"
    roles: "requiere scope fiscal"
    certainty:
      - "ESTIMADO (TaxEstimate)"
      - "CONFIRMADO (TaxObligation)"
    financial_semantics: "Hereda la variante estimado/confirmado de #40"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Igual que Detalle de Gasto"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 41"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps:
      - "G-1"
      - "G-2"
      - "G-3"
  - number: 42
    name: "Socios · Resumen / Retiros / Socios"
    module: "Socios"
    scr:
      - "SCR-PART-001"
      - "SCR-WITH-001"
      - "SCR-PART-002"
    surface_type: "workspace"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Workspace tabular con panel analítico"
    ds_components:
      - "secondary-nav"
      - "kpi"
      - "worklist"
      - "filters"
      - "money-value"
      - "status-badges"
      - "impact-block"
      - "empty"
      - "no-results"
    variants: "tres subvistas; por socio y por período"
    states:
      - "retiro confirmado"
      - "sin actividad"
      - "no calculable"
    actions:
      - "Registrar retiro…"
    roles: "sólo Administrador y Socio en su propio alcance"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "En MVP un PartnerWithdrawal existe oficialmente cuando el dinero salió: no hay retiro planificado, participación societaria, cap table, dividendos, aportes ni posición patrimonial"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Subvistas a selector; Retiros acumulados y Caja nunca se fusionan en una cifra"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 42"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 43
    name: "Detalle de Retiro"
    module: "Socios"
    scr:
      - "SCR-WITH-002"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero"
    ds_components:
      - "page-header"
      - "relationship-nav"
      - "financial-position"
      - "impact-block"
      - "evidence"
      - "audit-timeline"
      - "before-after"
    variants: "confirmado / revertido"
    states:
      - "con reversión"
      - "con incidencia"
    actions:
      - "Corregir…"
      - "Revertir retiro…"
    roles: "Administrador; Socio sólo lectura de los propios"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Sin semántica financiera propia más allá de la lectura de hechos confirmados."
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Relaciones a lista conservando el Movimiento que movió Caja"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 43"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 44
    name: "Detalle de Socio"
    module: "Socios"
    scr:
      - "SCR-PART-003"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle financiero (contraparte)"
    ds_components:
      - "page-header"
      - "financial-position"
      - "worklist"
      - "relationship-nav"
      - "audit-timeline"
      - "money-value"
    variants: "pestañas Retiros / Participación / Historial"
    states:
      - "sin actividad"
      - "no calculable"
    actions:
      - "Registrar retiro…"
    roles: "Administrador; Socio sólo el propio"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Sin semántica financiera propia más allá de la lectura de hechos confirmados."
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Pestañas a acordeón con contador"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 44"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 45
    name: "Documentos · Todos / Sin vincular / Incidencias"
    module: "Documentos"
    scr:
      - "SCR-DOC-001"
      - "SCR-DOC-002"
      - "SCR-DOC-003"
    surface_type: "workspace"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Worklist densa + Evidence"
    ds_components:
      - "secondary-nav"
      - "worklist"
      - "filters"
      - "evidence"
      - "certainty"
      - "candidate-comparison"
      - "status-badges"
      - "empty"
      - "no-results"
      - "loading"
    variants: "tres subvistas; con propuesta de IA o sin ella"
    states:
      - "procesamiento: recibido"
      - "procesando"
      - "procesado"
      - "error · vinculación: sin vincular"
      - "parcialmente vinculado"
      - "vinculado · con propuesta ◇"
      - "empty"
      - "no results"
    actions:
      - "Vincular a objeto…"
      - "Rechazar propuesta (no altera el Document)"
    roles: "según scope de los objetos vinculables"
    certainty:
      - "PROPUESTO (AI Proposal, requiere confirmación humana)"
    financial_semantics: "No existe «documento descartado»: permanecer Sin vincular no es un error financiero y rechazar una propuesta o un candidato no elimina ni invalida el Document, que sigue siendo Evidence"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Fila a tarjeta con miniatura, nombre, importe leído y estado de vinculación"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 45"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 46
    name: "Detalle de Documento"
    module: "Documentos"
    scr:
      - "SCR-DOC-004"
    surface_type: "route · detail"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002) · detalle canónico (SCR-GLOBAL-003)"
    primary_pattern: "Detalle de objeto de respaldo"
    ds_components:
      - "page-header"
      - "evidence"
      - "relationship-nav"
      - "certainty"
      - "candidate-comparison"
      - "audit-timeline"
      - "alert"
    variants: "sin vincular / parcialmente vinculado / vinculado"
    states:
      - "recibido"
      - "procesando"
      - "procesado"
      - "error de procesamiento"
      - "con propuesta ◇"
      - "sin permiso sobre el objeto vinculado"
    actions:
      - "Vincular…"
      - "Cambiar vínculo…"
      - "Rechazar propuesta"
    roles: "según scope del objeto vinculado"
    certainty:
      - "PROPUESTO (AI Proposal, requiere confirmación humana)"
    financial_semantics: "Evidence y Historial siguen siendo gramáticas visuales distintas. Rechazar una propuesta no cambia el estado del Document"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Visor y metadatos apilados conservando vínculos y decisión"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 46"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 47
    name: "Empresa"
    module: "Configuración"
    scr:
      - "SCR-SET-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Formulario de configuración"
    ds_components:
      - "page-header"
      - "form-material"
      - "entity-selector"
      - "alert"
      - "evidence"
      - "audit-timeline"
    variants: "datos de identidad, moneda base, período fiscal"
    states:
      - "guardado"
      - "INVALID"
      - "sin permiso"
    actions:
      - "Guardar configuración (no es operación financiera)"
    roles: "sólo Administrador"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "La moneda base es contexto de Company, no un filtro"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
      - "Evidence contextual (SCR-CONTEXT-002)"
    responsive_no_hide: "Una columna; los campos con efecto en cálculos declaran su alcance"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 47"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 48
    name: "Fiscal / IVA"
    module: "Configuración"
    scr:
      - "SCR-SET-002"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Formulario de configuración con vigencias"
    ds_components:
      - "page-header"
      - "form-material"
      - "date-input"
      - "money-input"
      - "alert"
      - "before-after"
      - "audit-timeline"
    variants: "alícuotas, condición fiscal, vigencias"
    states:
      - "cambio con vigencia futura"
      - "INVALID"
      - "sin permiso"
    actions:
      - "Guardar cambio fiscal con vigencia"
    roles: "sólo Administrador"
    certainty:
      - "ESTIMADO (TaxEstimate)"
      - "CONFIRMADO (TaxObligation)"
    financial_semantics: "Ningún cambio de configuración recalcula hechos ya confirmados"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Una columna conservando el par vigencia/valor"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 48"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps:
      - "G-2"
  - number: 49
    name: "Usuarios y acceso"
    module: "Configuración"
    scr:
      - "SCR-SET-003"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular + formulario de configuración sensible"
    ds_components:
      - "page-header"
      - "worklist"
      - "form-material"
      - "entity-selector"
      - "before-after"
      - "impact-block"
      - "alert"
      - "audit-timeline"
      - "status-badges"
    variants: "roles predefinidos ADMIN / OPERATOR / SELLER / OWNER; asociación de User con Seller o Partner; invitación y estado de acceso"
    states:
      - "invitación pendiente"
      - "acceso activo"
      - "acceso revocado"
      - "sin Seller asociado"
      - "sin permiso"
    actions:
      - "Invitar usuario…"
      - "Cambiar rol…"
      - "Asociar con Vendedor o Socio…"
      - "Revocar acceso…"
    roles: "sólo ADMIN; nadie amplía su propio rol"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "No es un editor rol × capability × scope: las capabilities son internas y el scope no se configura por objeto. El scope de SELLER deriva de User/Membership → Seller asociado → scope efectivo"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Lista por usuario conservando rol, estado de acceso y el resumen de alcance efectivo"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 49"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 50
    name: "Vendedores"
    module: "Configuración"
    scr:
      - "SCR-SET-004"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular"
    ds_components:
      - "worklist"
      - "form-material"
      - "money-value"
      - "certainty"
      - "alert"
      - "audit-timeline"
    variants: "activo / inactivo; porcentaje de comisión vigente"
    states:
      - "con porcentaje congelado en Ventas abiertas"
      - "inactivo con comisiones pendientes"
    actions:
      - "Nuevo vendedor…"
      - "Cambiar porcentaje (afecta sólo Ventas futuras)"
    roles: "sólo Administrador"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "El porcentaje congelado por Venta ya está resuelto en el patrón de comisión"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Fila a tarjeta con nombre, porcentaje vigente y estado"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 50"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 51
    name: "Categorías"
    module: "Configuración"
    scr:
      - "SCR-SET-006"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Catálogo tabular + formulario de configuración"
    ds_components:
      - "worklist"
      - "form-material"
      - "alert"
      - "audit-timeline"
      - "status-badges"
      - "empty"
    variants: "activa / inactiva"
    states:
      - "en uso por objetos existentes"
      - "inactiva con uso histórico"
      - "sin permiso"
      - "empty"
    actions:
      - "Crear categoría…"
      - "Renombrar…"
      - "Inactivar…"
      - "Reactivar…"
    roles: "sólo ADMIN"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "Catálogo plano: sin jerarquía padre/hijo, sin reordenación, sin fusión y sin familia separada de categorías de Venta. Inactivar nunca reclasifica hechos históricos"
    evidence_history_audit:
      - "History contextual (SCR-CONTEXT-001)"
    responsive_no_hide: "Fila a tarjeta con nombre, estado y uso histórico"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 51"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps: []
  - number: 52
    name: "Auditoría global"
    module: "Auditoría"
    scr: []
    design_contracts:
      - "NEW-UX-AUD-001"
    surface_type: "route"
    navigation_context: "Shell (SCR-GLOBAL-001) · secondary nav (SCR-GLOBAL-002)"
    primary_pattern: "Audit timeline global + export"
    ds_components:
      - "worklist"
      - "audit-timeline"
      - "filters"
      - "money-value"
      - "certainty"
      - "before-after"
      - "relationship-nav"
      - "insufficient-data"
      - "empty"
      - "no-results"
      - "export-context-summary"
    variants: "por objeto, actor, tipo de evento y período; vista de línea de tiempo o tabular"
    states:
      - "loading"
      - "no results"
      - "sin permiso"
      - "volumen alto"
      - "parcial"
    actions:
      - "drill-down y navegación contextual · sin acciones materiales"
    roles: "sólo Administrador; los eventos se filtran por scope"
    certainty:
      - "CONFIRMADO · hechos materiales registrados"
    financial_semantics: "ID UX aprobado (BASE-12 / BASE-09); no se sustituye por un SCR inventado"
    evidence_history_audit:
      - "AuditEvent material · Financial / Security / Integrity"
      - "Evidence referenciada, nunca binaria en export"
    responsive_no_hide: "La línea de tiempo a bloques con fecha superior; nunca se pierde el actor ni el efecto financiero"
    accessibility: "WCAG 2.2 AA · foco visible · estados nunca sólo por color · importes con signo y moneda legibles · provenance nunca sólo en hover"
    regression_refs:
      - "DS:regression"
      - "Screen Coverage Matrix v2 · fila 52"
    baseline_refs:
      - "CPY-BASE-01…14"
      - "CPY-DESIGN-BASELINE v1.0"
    coverage_level: "A · COVERED"
    implementation_gaps:
      - "G-4"
      - "G-5"
      - "G-6"
      - "G-7"
```

---

# PARTE IV — DESIGN SYSTEM MANIFEST

**Versión:** `v1.5`
**Estado:** `FROZEN FOR IMPLEMENTATION HANDOFF`
**Componentes activos:** 73
**Dirección visual:** «Libro de cuentas» — densidad alta, jerarquía por superficie y borde antes que por sombra, cifras tabulares, tema claro único en MVP.

Este manifest es normativo para referenciar `DS:<component-id>` desde un issue sin abrir el bundle. El contrato detallado de cada componente vive en `CPY-DESIGN-BASELINE v1.0` y en el bundle `Design System v1.5`, que permanece como referencia externa: **no se incrusta CSS, JS, fuentes binarias ni markup**.

## Historial incremental

- **v1** · Consolidación de pilotos
- **v1.1** · C1 · multi-object workbench patterns
- **v1.1 · C2** · #37 Forecast workspace
- **v1.1 · C3** · #24 Recurrentes
- **v1.2 · B1** · Commands materiales #12 · #22 · #34 · #38 · #42
- **v1.3 · B2** · Documentos #45 · #46
- **v1.4 · B3** · Configuración sensible #48 · #49
- **v1.5 · B4** · Variantes de lectura #9 · #40 · #52

Cada revisión promueve variantes validadas en un bloque sin redefinir patrones ya congelados. Rechazada en v1.5: `replacement-reference`. Diferida y no bloqueante: `temporal-series-diff`.

## Inventario normalizado

| id | grupo | scope | base / propósito | variants | states | noHide | validatedIn |
|---|---|---|---|---|---|---|---|
| `DS:shell` | Estructura | compartido | Contener toda la aplicación: global bar, sidebar y área de contenido. | desktop (sidebar fija) · tablet (sidebar comprimida) · estrecho (sidebar en menú) | normal | Nunca oculta el indicador de Revisión ni el contexto de empresa. | v1 · pilotos |
| `DS:sidebar` | Estructura | compartido | Navegación funcional de los 12 módulos agrupados por naturaleza. | grupos: Posición · Ciclo comercial · Obligaciones y socios · Respaldo | default · activo (peso 600 + filete de 3px interactive/action) · con contador | Ningún módulo desaparece por ancho. | v1 · pilotos |
| `DS:global-bar` | Estructura | compartido | Búsqueda global, captura rápida, indicador de Revisión, contexto de empresa y sesión. | completa · comprimida | normal · búsqueda activa | Nunca oculta el contador de Revisión ni la moneda/empresa de contexto. | v1 · pilotos |
| `DS:secondary-nav` | Estructura | compartido | Navegación interna de un módulo o filtro de familias. | pestañas de módulo · pestañas de familia con contador · pestañas de detalle con contador de objetos | activa · inactiva | Ningún objeto queda fuera de vista sin quedar contado. | v1 · pilotos |
| `DS:page-header` | Estructura | compartido | Identidad de la superficie: breadcrumb, título, contexto, estados y acciones. | worklist · detalle canónico · operación material | normal · con incidencia | Nunca oculta identidad, estados ni acción primaria. | v1 · pilotos |
| `DS:breadcrumb` | Navegación | compartido | Situar el objeto en el dominio, no en la ruta técnica. | 2 niveles · 3 niveles | normal | Nunca oculta el nivel actual ni el origen. | v1 · pilotos |
| `DS:back-to-origin` | Navegación | compartido | Volver a la cola de trabajo preservando filtros, orden y scroll. | con recuento de filtros · sin filtros activos | normal | Nunca pierde silenciosamente el estado de la worklist. | v1 · pilotos |
| `DS:kpi` | Datos | compartido | Presentar una posición o un agregado con su certeza, composición y drill-down. | posición actual · período · horizonte · agregado de vista filtrada | normal · $0 verificado · sin actividad · sin datos suficientes · no calculable + subtotal · loading | Nunca convierte un no calculable en 0 ni presenta un subtotal como total oficial. | v1 · pilotos |
| `DS:money-value` | Datos | compartido | Escribir un importe de forma inequívoca. | confirmado · estimado (≈) · propuesto (◇) · delta (▲/▼) · no calculable | positivo · negativo · cero | Nunca oculta, trunca ni convierte en cero un negativo. | v1 · pilotos |
| `DS:financial-position` | Datos | compartido | Mostrar juntas las cifras que suelen confundirse: económico, facturado, cobrado, saldo, CxC. | Venta · Cliente · Caja | completa · parcial · con no calculable | Nunca fusiona facturado con cobrado ni cobrado con saldo. | v1 · pilotos |
| `DS:original-adjust-current` | Datos | compartido | Conservar la historia del importe sin insinuar error. | matriz Neto/IVA/Total · par compacto · antes → después | sin ajustes · con ajustes | Nunca sobrescribe el original ni esconde el ajuste. | v1 · pilotos |
| `DS:certainty` | Semántica | compartido | Declarar si algo es Confirmado, Estimado o Propuesto. | badge · prefijo de cifra · trama de serie de gráfico | confirmado · estimado · propuesto | Nunca presenta un Propuesto como Confirmado ni al revés. | v1 · pilotos |
| `DS:status-badges` | Semántica | compartido | Mostrar simultáneamente los ejes de estado de un objeto. | 4 ejes de Venta: cobro, facturación, vencimiento, Revisión · eje único · pila en celda | 1 a 4 badges | Nunca reduce los ejes a un badge único. | v1 · pilotos |
| `DS:review-indicator` | Semántica | compartido | Exponer la carga pendiente de Revisión visible en el scope del usuario. | global bar · sidebar · por familia | con críticas · sin críticas · cero | Nunca cuenta items que el usuario no puede ver, ni omite los que ve pero no puede resolver. | v1 · pilotos |
| `DS:worklist` | Datos | compartido | Cola de trabajo densa donde una fila es un objeto con trabajo pendiente. | agrupada por urgencia · plana con orden libre · tabla de relación | normal · loading · empty · no results · fila con integridad crítica · sin permiso de acción | Nunca oculta filas con saldo no calculable ni las ordena con un valor artificial. | v1 · pilotos |
| `DS:filters` | Datos | compartido | Restringir el conjunto con predicados reales y visibilidad permanente. | canónicos · adicionales · de stress/demostración (etiquetados) | activo · removible · ninguno | Nunca aplica un umbral monetario o de canal por defecto. | v1 · pilotos |
| `DS:group-header` | Datos | compartido | Encabezar un grupo conceptual con su recuento y su suma. | vencidas · vence hoy · próximas · sin fecha · prioridad de Revisión | con items · vacío (no se renderiza) | Nunca agrupa sin declarar el criterio. | v1 · pilotos |
| `DS:form-material` | Formularios | compartido | Capturar los datos de una operación que moverá o imputará dinero. | Dinero · Identificación · Aplicaciones | vacío · válido · INVALID · bloqueado por STALE · readonly por origen (movimiento existente) | Nunca oculta Allocations, impacto ni confirmación. | v1 · pilotos |
| `DS:money-input` | Formularios | compartido | Introducir un importe. | editable · derivado de origen (readonly) · en celda de Allocation | normal · error · readonly · excede | Nunca acepta silenciosamente un valor que rompe la aritmética. | v1 · pilotos |
| `DS:date-input` | Formularios | compartido | Introducir o mostrar una fecha financiera. | fecha efectiva · vencimiento · fecha esperada · fecha económica | normal · readonly · vencida · stale | Nunca muestra una fecha sin decir qué significa. | v1 · pilotos |
| `DS:entity-selector` | Formularios | compartido | Elegir Cliente, Cuenta, Venta u otro objeto del dominio. | inline · con creación inline · precargado por contexto | vacío · elegido · no encontrado · sin permiso | Nunca revela entidades fuera del scope del usuario. | v1 · pilotos |
| `DS:allocation-editor` | Operación material | compartido | Repartir un importe entre Ventas mostrando el efecto en cada saldo. | una Venta · varias Ventas · con remanente | equilibrado · con remanente · sobre-aplicado (INVALID) | Nunca convierte un remanente en saldo a favor por defecto. | v1 · pilotos |
| `DS:financial-preview` | Operación material | compartido | Mostrar el efecto exacto antes del commit. | panel permanente · resumen en modal · bloque en Revisión | válido · bloqueado · recalculado por STALE | Nunca se omite, ni siquiera cuando el impacto en Caja es nulo. | v1 · pilotos |
| `DS:impact-block` | Operación material | compartido | Declarar el efecto sobre Caja. | entrada · salida · sin cambio · indeterminado | +importe · −importe · sin cambio · ? sin confirmar | Nunca sustituye «sin cambio» por $ 0 ni «? sin confirmar» por una cifra. | v1 · pilotos |
| `DS:before-after` | Operación material | compartido | Mostrar una corrección conservando el valor anterior. | par horizontal · fila de tabla · evento de historial | propuesto · confirmado | Nunca borra el valor anterior. | v1 · pilotos |
| `DS:evidence` | Respaldo | compartido | Presentar archivos que respaldan hechos. | tarjeta de archivo · lista compacta · ausencia declarada | adjunta · pendiente de recibir · propuesta por IA sin vincular | Nunca se confunde con el Historial ni sustituye a la Factura. | v1 · pilotos |
| `DS:audit-timeline` | Respaldo | compartido | Narrar qué cambió, cuándo, quién y con qué efecto. | completa · resumida en panel | normal · sin eventos (imposible tras el alta) | Nunca omite el efecto sobre Caja/CxC de cada evento. | v1 · pilotos |
| `DS:relationship-nav` | Navegación | compartido | Recorrer las identidades relacionadas sin fusionarlas. | mapa de 4 tarjetas · pestañas con contador · tabla de relación | normal · objeto parcialmente fuera de scope | Nunca presenta el importe de un objeto como si fuera de esta Venta. | v1 · pilotos |
| `DS:candidate-comparison` | Revisión | compartido | Comparar candidatos de conciliación con sus razones. | 2–3 candidatos · candidato único · sin candidatos | coincidencia alta · parcial · baja · empate declarado | Nunca oculta razones en contra ni aplica un candidato automáticamente. | v1 · pilotos |
| `DS:review-queue` | Revisión | compartido | Cola única transversal ordenada por prioridad y antigüedad. | todas · por familia | con items · vacía · filtrada sin resultados | Nunca permite cerrar un item sin resolver su causa. | v1 · pilotos |
| `DS:review-context` | Revisión | compartido | Responder qué sabemos, qué falta, qué propone el sistema, Evidence e impacto de confirmar. | resolución simple · handoff material · bloqueada por permiso | normal · con presencia de otro usuario · revalidación STALE | Nunca presenta impacto como cierto cuando el resultado es indeterminado. | v1 · pilotos |
| `DS:presence` | Revisión | compartido | Indicar que otra persona está resolviendo el item ahora. | banner en contexto | activa | Nunca sustituye la revalidación autoritativa al resolver. | v1 · pilotos |
| `DS:alert` | Comunicación | compartido | Comunicar una condición que requiere lectura, distinguiendo incidencia de alerta informativa. | crítica · atención · informativa · éxito | con acción · sin acción | Nunca llama incidencia a una alerta informativa. | v1 · pilotos |
| `DS:empty` | Estados | compartido | Declarar que no existe el objeto. | worklist vacía · sin Evidence · sin relaciones | normal | Nunca se confunde con «sin resultados». | v1 · pilotos |
| `DS:no-results` | Estados | compartido | Declarar que la consulta no coincide. | con filtros activos | normal | Nunca sugiere que no hay datos. | v1 · pilotos |
| `DS:insufficient-data` | Estados | compartido | Declarar que una cifra no puede calcularse. | por datos insuficientes (?) · por inconsistencia de integridad | KPI · celda · agregado con subtotal | Nunca sustituye por $ 0 ni exporta sólo las filas calculables. | v1 · pilotos |
| `DS:loading` | Estados | compartido | Indicar que los datos llegan. | esqueleto de tabla · esqueleto de KPI | normal | Nunca finge una cifra. | v1 · pilotos |
| `DS:processing` | Estados | compartido | Indicar que una operación material está en curso. | pantalla de operación · en línea | normal | Nunca deja creer que ya se confirmó. | v1 · pilotos |
| `DS:recoverable-error` | Estados | compartido | Informar de un fallo antes del commit. | de operación · de lectura de datos | con reintento · con vuelta a captura | Nunca ambigua sobre si hubo commit. | v1 · pilotos |
| `DS:stale` | Estados | compartido | Avisar de que el contexto cambió y bloquear la confirmación. | en captura · al resolver un Review Item · en datos de consulta | bloqueante · informativo | Nunca deja confirmar sobre datos superados. | v1 · pilotos |
| `DS:result-unknown` | Estados | compartido | Representar una confirmación cuyo resultado no se conoce. | recuperación transitoria · escalada a Review Item | verificando · verificado con commit · verificado sin commit | Nunca se muestra como éxito ni como fallo. | v1 · pilotos |
| `DS:success` | Estados | compartido | Mostrar el resultado registrado y los objetos afectados. | cobro · pago · corrección | normal | Nunca omite qué movimiento se creó o reutilizó. | v1 · pilotos |
| `DS:modal-drawer` | Estructura | compartido | Confirmar (modal) o consultar en contexto (drawer). | modal de confirmación · drawer de lectura contextual | abierto · cerrado | El modal nunca resume el impacto sin la cifra de Caja. | v1 · pilotos |
| `DS:forecast-block` | Datos | compartido | Proyectar la evolución de Caja desde la Caja actual con una única curva base y cuatro clases de certeza. | horizonte 30 · horizonte 60 · horizonte 90 (default) | normal · con mínimo negativo · datos insuficientes · con advertencia de diferencias abiertas de Cuenta | Nunca trunca negativos, nunca pondera por probabilidad y nunca presenta «Caja libre estimada · 30 d» como si fuera «Caja proyectada»: son métricas distintas. | v1 · pilotos |
| `DS:payment-preview` | Operación material | compartido | Mostrar el efecto de un Pago antes del commit, reutilizando el patrón material del Cobro. | pago de Gasto · pago de Comisión · pago de obligación impositiva | dinero nuevo saliente · clasificación de CashMovement existente · con anticipo o importe sin imputar · INVALID · STALE | Nunca oculta Allocations, importe sin imputar, impacto en compromisos ni el bloque Caja. No incluye retenciones, percepciones, orden de pago ni aprobación multinivel: no existen en el dominio del MVP. | v1 · pilotos |
| `DS:directional-invoice-detail` | Lectura y auditoría · v1.5 | compartido | Representar una Invoice emitida y una recibida con la misma arquitectura de detalle canónico, parametrizando vocabulario, contraparte, objeto económico asignado, tratamiento fiscal y acciones correctivas. | direction: OUTBOUND · direction: INBOUND | sin asignar · asignación parcial · asignación completa · con diferencias documentales · corregida · anulada por Command correctivo · sin Document asociado | dirección · contraparte · total documentado · neto asignado · neto sin asignar · IVA · estado documental y de asignación | #9 · SCR-INV-SAL-002 · SCR-INV-EXP-002 |
| `DS:estimate-confirmed-pair` | Lectura y auditoría · v1.5 | scoped · Impuestos | Presentar la estimación y la obligación confirmada de un mismo concepto y período sin que se lean como una sola cifra ni como dos deudas. | sólo estimación · sólo obligación · par con diferencia · estimación reemplazada · no calculable | activa · reemplazada · superada · datos insuficientes | etiqueta de certeza de cada cifra · la relación de reemplazo cuando existe | #40 · SCR-TAX-001 · SCR-TAX-002 |
| `DS:audit-event-row` | Lectura y auditoría · v1.5 | compartido | Representar un AuditEvent material como fila investigable sin exponer UUID como identidad primaria. | scope Financial · scope Security · scope Integrity | ok · fallido · RESULT_UNKNOWN · correctivo · corregido posteriormente · incidencia de integridad | timestamp · acción · objeto/ID humano · actor · impacto | #52 · NEW-UX-AUD-001 · reutilizable en History contextual |
| `DS:audit-change-detail` | Lectura y auditoría · v1.5 | compartido | Reconstruir qué cambió y por qué, con procedencia y correlación, sin sugerir corrección desde la auditoría. | cambio material completo · referencia a versión externa · creación sin before · evento correctivo · acceso/seguridad sin before financiero | ok · fallido · RESULT_UNKNOWN · incidencia | actor · canal · momento · objeto · motivo cuando existe | #52 · reutilizable en History de #4, #12 y #46 |
| `DS:export-context-summary` | Lectura y auditoría · v1.5 | compartido | Declarar en pantalla y dentro del archivo qué se exportó, con qué filtros, por quién y con qué alcance. | previsualización · autorizado · bloqueado por permisos · ExportJob asíncrono | previsualización · autorizado · bloqueado · solicitado · procesando · listo · fallido | filtros aplicados · rango · actor · momento de generación | #52 · reutilizable en todo export del producto |
| `DS:effective-config-version` | Configuración sensible · v1.4 | compartido | Presentar una configuración versionada con vigencias sin editar el pasado ni confundir programada con activa. | parámetro escalar · conjunto admitido · parámetro de estimación | HISTORICAL (dejó de regir al llegar el effective_from de su sucesora) · CURRENT · SCHEDULED · SUPERSEDED (reemplazada explícitamente antes o después de regir) · CANCELLED (anulada sin llegar a ser efectiva) | Qué rige ahora, desde cuándo cambiará y qué regía antes. | #48 Fiscal / IVA |
| `DS:sensitive-change-preview` | Configuración sensible · v1.4 | compartido | Declarar un cambio no monetario: qué cambia para los hechos futuros, qué queda intacto en los pasados y qué efecto de seguridad tiene. | configuración con vigencia · acceso con efecto de seguridad | cambio simple · con vigencia futura · step-up requerido · step-up pendiente o caducado · bloqueado por DOMAIN_CONFLICT · bloqueado por PREVALIDATION · sin permiso para decidir | Que los hechos confirmados no cambian, que la autoría permanece y el efecto de seguridad cuando existe. | #48 · #49 |
| `DS:membership-state` | Configuración sensible · v1.4 | compartido | Presentar el estado de acceso de un User sin mezclarlo con estados ajenos que se le parecen. | fila de lista · cabecera de detalle | INVITED · ACTIVE · SUSPENDED · DEACTIVATED | Que el estado de acceso es independiente del estado de la identidad económica y del IdP. | #49 Usuarios y acceso |
| `DS:effective-access-summary` | Configuración sensible · v1.4 | scoped · Acceso · lectura | Traducir rol, asociación y scope a una lectura comprensible de qué puede y qué no puede hacer una persona. | fila · detalle · comparativo dentro de un Preview | con asociación · sin asociación económica · Seller asociado inactivo · comparativo antes/después | Lo que la persona no podrá hacer, y que este resumen es presentación y no un formulario. | #49 · Preview de cambio de rol · invitación |
| `DS:document-state-pair` | Documentos y Evidence · v1.3 | compartido | Presentar los dos ejes independientes de un Document sin colapsarlos en un status único. | fila de worklist · cabecera de detalle | las doce combinaciones de los dos ejes · con incidencia · sin incidencia | Los dos ejes simultáneamente y el motivo de la incidencia cuando existe. | #45 Documentos · #46 Detalle de Documento |
| `DS:document-viewer` | Documentos y Evidence · v1.3 | scoped · Documentos y Evidence | Contener el Original como ancla inmutable y resolver cada formato sin confundirlo nunca con un derivado. | previewAllowed · downloadAllowed · accessRestricted · derivedPresentation · formatUnavailable | visor disponible · derivado etiquetado · visualizar sin descargar · acceso restringido con motivo · formato no representable | Que lo mostrado es el Original y no un derivado, y el motivo exacto cuando no se puede mostrar. | #46 Detalle de Documento |
| `DS:provenance-chain` | Documentos y Evidence · v1.3 | compartido | Exponer la procedencia de forma progresiva, de la fuente resumida a la inspección forense. | summary · detail · forensic | resumida · detallada · forense · con Evidence contradictoria · con confirmación humana | Que existe Evidence contradictoria y qué versión respalda cada valor. | #46 · #12 · Review |
| `DS:field-evidence-comparison` | Documentos y Evidence · v1.3 | compartido | Comparar hasta cuatro procedencias simultáneas del mismo campo sin perder cuál es cada una. | cuatro columnas · tres columnas · dos columnas | completa · sin confirmado · sin interpretación · con contradicción declarada · con abstención | La columna observada cuando existe, la abstención cuando la hay y la procedencia de cada valor. | #46 · Review documental · #12 |
| `DS:interpretation-version` | Documentos y Evidence · v1.3 | compartido | Distinguir el rol funcional de cada versión de interpretación de un mismo original. | una sola versión · varias versiones coexistiendo | utilizada históricamente · activa · más reciente · revisada y no adoptada · superseded | Qué versión participó en la decisión histórica y que el hecho confirmado no se ha modificado. | #46 · Review de reinterpretación |
| `DS:two-sided-cash-impact` | Operación material · v1.2 | compartido | Declarar el efecto de un hecho único que produce dos CashMovements reales en dos Cuentas, sin elegir entre mostrar una pata, mostrar un neto o mentir. | dos patas nuevas · una pata reutilizada y una creada · una pata sin observación externa · indeterminado | dos patas nuevas · pata reutilizada · pata sin observación externa · INVALID por Cuenta única · STALE · RESULT_UNKNOWN | Los dos brutos y el consolidado, simultáneamente. | #34 Registrar Transferencia |
| `DS:classification-impact` | Operación material · v1.2 | compartido | Expresar que la Caja no cambia porque el Movimiento ya existía, y que aun así cambian la clasificación y algunos acumulados. | clasificación nueva · reclasificación · clasificación de historia con contraparte inactiva | clasificación nueva · reclasificación · bloqueada por conciliación · permitida con advertencia | El Movimiento reutilizado, la clasificación anterior y el acumulado afectado. | #42 Registrar Retiro · #22 y #34 al reutilizar un Movimiento |
| `DS:commission-adjustment-impact` | Operación material · v1.2 | compartido | Mostrar juntas las tres lecturas de un ajuste de comisión: pendiente, Payment histórico intacto y posición a compensar. | pendiente suficiente · pendiente insuficiente · totalmente pagada · derivado de reversión monetaria | pendiente suficiente · pendiente insuficiente · totalmente pagada · derivado de chargeback | El Payment histórico, la posición de compensación y que la Caja no cambia hoy. | #38 Ajuste de Comisión · #12 cuando la comisión ya se pagó |
| `DS:offset-position` | Operación material · v1.2 | compartido · lectura | Presentar el importe a recuperar de un Seller cuando un ajuste excede lo pendiente y ya hubo pago, sin convertirlo en una posición consolidada más. | abierta · parcialmente compensada · sin vía de compensación conocida | abierta · parcialmente compensada · Seller inactivo con saldo vigente | Que es derivada, que no es CxC y que su materialización futura tendrá su propio efecto de Caja. | #38 · #12 · consulta de Comisiones |
| `DS:correction-cause-selector` | Operación material · v1.2 | scoped · Corrections | Elegir la causa de dominio antes de capturar, cuando cuatro hechos financieros distintos se disfrazan de la misma petición humana. | cuatro causas de corrección de Cobro · subconjunto por permiso | sin causa elegida · causa elegida · causa no disponible por permiso · ninguna causa aplica | El efecto de Caja de cada causa y la salida a Revisión cuando ninguna aplica. | #12 Corrección / reversión de Cobro |
| `DS:multi-object-workbench` | Workbench · v1.1 | compartido | Trabajar con muchos objetos relacionados en construcción conservando identidad, procedencia, estado y decisión de cada uno, sin convertir la lista en fuente de verdad. | items de lote (#31) · dos conjuntos enfrentados (#36) · sólo lectura histórica | loading · vacío · con filtro · con selección · en processing · con resultado parcial · sólo lectura | La identidad de la fila, su importe con dirección, su condición y su decisión pendiente. | #31 Importar Movimientos · #36 Conciliación de Cuenta |
| `DS:workbench-summary` | Workbench · v1.1 | compartido | Mantener visible el agregado del conjunto mientras se trabaja fila a fila, con drill-down inmediato a las filas que componen cada cifra. | resumen de lote · resumen de conciliación | antes de confirmar · en processing · después del resultado · con condición bloqueante | Ninguna cifra desaparece al desplazarse o seleccionar, y las derivadas se identifican como tales. | #31 · #36 |
| `DS:row-provenance` | Workbench · v1.1 | compartido | Declarar de dónde viene cada fila: archivo y línea, captura manual, lote anterior, propuesta del sistema o corrección. | de archivo · de captura manual · de lote previo · de propuesta · de corrección | con referencia externa · sin referencia externa | El origen del dato y su referencia externa cuando existe. | #31 · #36 |
| `DS:row-decision` | Workbench · v1.1 | compartido | Expresar la decisión de dominio sobre una fila con opciones enumeradas y su consecuencia declarada. | decisión de imputación de item · decisión de grupo de conciliación | sin decidir · decidida · bloqueada por dominio · no ofrecida por identidad fuerte · no ofrecida por permiso | La consecuencia de la decisión y el motivo cuando una opción no se ofrece. | #31 · #36 |
| `DS:conflict-marker` | Workbench · v1.1 | compartido | Distinguir un conflicto de dominio de un fallo técnico, y una semejanza de una identidad. | conflicto de dominio · fallo técnico reintentable · posible duplicado sin identidad fuerte | abierto · derivado a Revisión · reintentable | La naturaleza del problema y su destino. | #31 · #36 |
| `DS:selection-summary` | Workbench · v1.1 | scoped · Reconciliation | Saber al instante qué se ha seleccionado de cada lado, cuánto suma y qué diferencia hay antes de formar un grupo. | selección vacía · un solo lado · ambos lados | vacía · diferencia cero · con diferencia | La diferencia de la selección, incluso cuando es cero, y que es del grupo y no global. | #36 |
| `DS:match-group` | Workbench · v1.1 | scoped · Reconciliation | Representar una unidad de conciliación entre items observados y Movimientos canónicos, con totales, diferencia, estado, procedencia y razones. | 1↔1 · 1↔N · N↔1 · N↔M | propuesto · confirmado · no cerrable · superseded | La diferencia del grupo y qué lado es observación y qué lado es canónico. | #36 |
| `DS:processing-result` | Workbench · v1.1 | scoped · Imports | Comunicar progreso y resultado cuando el commit no es atómico: unos items ya son verdad financiera y otros no existen todavía. | en curso · parcial · completo con incidencias · completo sin incidencias | en curso · parcial con pendientes · completo con fallos · completo | Que el lote no es una transacción única, y el impacto ya confirmado. | #31 |
| `DS:chart` | Datos | compartido | Mostrar evolución de Caja y composición por certeza. | línea de Forecast 30/60/90 · barras de entradas/salidas · composición | normal · datos insuficientes · con zona negativa | Nunca mezcla confirmado con estimado en una misma serie indistinguible. | v1 · pilotos |


---

# PARTE V — DECISION REGISTER B1–B4

Registro de las decisiones de diseño que cerraron cada bloque. Los prototipos HTML permanecen como referencia visual externa y no se incrustan.

## B1 · Commands materiales — `FROZEN`

**Objetivo.** Cerrar los Commands que mueven dinero o corrigen hechos ya confirmados.
**Superficies.** #12 · #22 · #34 · #38 · #42.
**DS additions.** v1.2: `two-sided-cash-impact`, `classification-impact`, `commission-adjustment-impact`, `offset-position`, `correction-cause-selector`.
**Regression.** `regressionB1`.

| Gap | Cierre |
|---|---|
| G-1 | Seller offset: la comisión negativa no se paga; queda como posición compensable declarada, nunca como deuda invisible del vendedor |
| G-2 | Refund y Collection Allocation no se fusionan: el reembolso es un hecho monetario propio |
| G-3 | Reversión parcial admitida con importe explícito; el hecho original permanece |
| G-4 | La comisión bancaria es un Expense separado, nunca un neteo del importe transferido |
| G-5 | PartnerWithdrawal histórico conserva su categoría propia; no se reclasifica como gasto |
| G-6 | La reversión de transferencia revierte ambas patas con correlación común |
| G-7 | La transferencia es atómica: una pata sin la otra escala como incidencia de integridad |
| G-8 | Reconciliation reemplazada: la confirmada pasa a Reemplazada y «Conciliada hasta» retrocede al último corte válido |

**Recurrentes.** La regla es versionable: editar crea una `RuleVersion` efectiva sólo para la proyección futura. Las ocurrencias materializadas conservan la versión y el valor que las gobernó. Cierra el único gap UX abierto de la Design Baseline v0.1.

## B2 · Documentos, Evidence y procedencia — `FROZEN`

**Objetivo.** Separar original, procesamiento, interpretación y hecho oficial.
**Superficies.** #45 · #46 · #47 y los contextos de Evidence.
**DS additions.** v1.3: `document-state-pair`, `document-viewer`, `provenance-chain`, `field-evidence-comparison`, `interpretation-version`.
**Regression.** `regressionB2`.

| Gap | Cierre |
|---|---|
| G2-1 | Identidad del receipt: `StoredBlob` ≠ `DocumentReceipt` ≠ `Document` |
| G2-2 | Conflicto de interpretación: la versión más reciente no es automáticamente la correcta |
| G2-3 | Segmentación versionada; un archivo puede contener varias `DocumentUnit` |
| G2-4 | Roles y capabilities de procesamiento separados de los financieros |
| G2-5 | Conflicto de Evidence: se muestran ambas lecturas comparadas, no se elige en silencio |
| G2-6 | Supresión y restricción de acceso son un eje propio, no un estado más del documento |
| G2-7 | Duplicado físico ≠ duplicado de receipt ≠ duplicado económico: no se fusiona por checksum |

## B3 · Configuración sensible — `FROZEN`

**Objetivo.** Configuración fiscal versionada y gestión de acceso sin reescribir historia.
**Superficies.** #48 · #49.
**DS additions.** v1.4: `effective-config-version`, `sensitive-change-preview`, `membership-state`, `effective-access-summary`.
**Regression.** `regressionB3`.

| Gap | Cierre |
|---|---|
| G3-1 | Configuración fiscal efectiva: `HISTORICAL` / `CURRENT` / `SCHEDULED` / `SUPERSEDED` / `CANCELLED`, seleccionada por `economic_date` |
| G3-2 | Roles y capabilities predefinidos; sin permission builder |
| G3-3 | Asociación SELLER: INVITED puede existir sin asociación; ACTIVE exige exactamente una asociación Seller válida del mismo workspace, resuelta en el propio Command |
| G3-4 | Invariante de último ADMIN activo validado en la transacción; la self-demotion `ADMIN → OPERATOR` falla con `DOMAIN_CONFLICT` antes del commit |
| G3-5 | IVA computable: `SIN DETERMINAR` / `NO COMPUTABLE` / `PARCIAL` / `COMPUTABLE` |
| G3-6 | Semántica de SUSPENDED: conserva la Membership y la autoría histórica |
| G3-7 | `authorization_version` se incrementa en la misma transacción e invalida el ActorContext previo |

## B4 · Variantes de lectura — `FROZEN`

**Objetivo.** Cerrar las tres últimas superficies sin introducir patrones raíz.
**Superficies.** #9 · #40 · #52.
**DS additions.** v1.5: `directional-invoice-detail`, `estimate-confirmed-pair`, `audit-event-row`, `audit-change-detail`, `export-context-summary`. Rechazada `replacement-reference`.
**Regression.** `regressionB4` (14 casos).

- **Invoice.** Posición documental propia; el contexto de liquidación es derivado y READ-ONLY.
- **Tax workspace.** Estimación y obligación confirmada nunca se suman; la obligación sustituye a la estimación y la historia se conserva.
- **Auditoría global.** Sólo lectura sobre AuditEvents materiales, ámbitos separados, export que declara su contexto.
- **Gaps.** G-8 y G-9 cerrados; G-1…G-7 quedan explícitos.

---

# PARTE VI — REGISTROS TRANSVERSALES

## 6.1 · Índice de normalización conceptual (D-PLAN-081)

`D-PLAN-081` reconoce conceptos introducidos después de `CPY-BASE-02`. No son informales: su semántica y ownership están cerrados por BASE-06, BASE-07 y BASE-13. Este índice los hace navegables sin crear decisiones nuevas.

| Concepto | Definido en | Ownership | Persiste o deriva | Relaciones | Impacto en Cash / Forecast / Audit | IDs normativos |
|---|---|---|---|---|---|---|
| **EconomicAdjustment** | BASE-06 §4 | Dominio económico del objeto ajustado | Persiste | Sale · Expense · Receivable · Payable | No mueve Caja por sí solo; ajusta la posición económica y queda en Audit | `D-EXC-*` BASE-06 |
| **Refund / Reembolso** | BASE-06 §6 · §12 · §18 | Hecho monetario propio | Persiste | Collection · Payment · CashMovement | Mueve Caja en sentido inverso; no es una Allocation negativa | `D-EXC-*` BASE-06 |
| **MonetaryReversal** | BASE-06 §5 | Hecho correctivo monetario | Persiste | Collection · Payment · CashMovement | Revierte el efecto en Caja; el hecho original permanece y ambos quedan enlazados en Audit | `D-EXC-*` BASE-06 |
| **CashAdjustment** | BASE-06 §32 | FinancialAccount | Persiste | FinancialAccount · CashMovement | Modifica Caja con Preview y Audit; contextual a Caja, Cuenta y Movimiento | `D-EXC-*` BASE-06 |
| **Customer credit / saldo a favor** | BASE-03 §18 · BASE-05 `FLW-COL-003` | Posición derivada del Cliente | Deriva de Collections no imputados | Collection · Sale · Receivable | El dinero ya está en Caja; imputarlo después no vuelve a moverla | `FLW-COL-003` |
| **Observed balance** | BASE-07 §6 | Observación externa de la Cuenta | Persiste como observación | FinancialAccount · Reconciliation | No recalcula Caja por sí solo; genera diferencia de conciliación. Ausente ≠ `$ 0` | §6 BASE-07 |
| **Expected cash date** | BASE-07 §15 | Proyección | Deriva | Receivable · Payable · recurrentes · TaxEstimate | Ordena el Forecast; no es un hecho | §15 BASE-07 |
| **Certainty classes** | BASE-01 §8 · BASE-07 §14 | Presentación y Forecast | Deriva | Todo objeto financiero | FC-1…FC-4 en Forecast; `CONFIRMADO/ESTIMADO/PROPUESTO` en superficie | §8 BASE-01 · §14 BASE-07 |

**`TRACEABILITY GAP`:** ninguno. Los ocho conceptos tienen contrato suficiente en las fuentes de Nivel 1.

## 6.2 · Índice de entidades y proyecciones

Consolida lo decidido; no rediseña el modelo. Fuente: BASE-02 §3, BASE-04, BASE-12, BASE-13 §6–§8.

| Clase | Entidades |
|---|---|
| **Fuente de verdad persistida** | Sale · Expense · Collection · Payment · CashMovement · AccountTransfer · TaxObligation · PartnerWithdrawal · SalesCommission generada · FinancialAccount |
| **Soporte persistido** | Invoice · RecurringExpense (+ RuleVersion) · Document · DocumentReceipt · StoredBlob · DocumentUnit · Customer · Supplier · Seller · Partner · User · Membership |
| **Allocations y relaciones** | InvoiceSaleAllocation · InvoiceExpenseAllocation · CollectionSaleAllocation · PaymentExpenseAllocation · PaymentCommissionAllocation · PaymentTaxAllocation |
| **Projections / read models** | Receivable (CxC) · Payable (CxP) · las cifras de Caja · Forecast · posiciones de comisión · saldo a favor de cliente |
| **Estados derivados** | Estado de cobro · de facturación · de asignación documental · de conciliación · de vigencia de configuración |
| **Propuestas de IA** | AIProposal (+ ProposalVersion) |
| **Documentos y evidencia** | Evidence · InterpretationVersion · SegmentationVersion · ProcessingRun |
| **Auditoría y seguridad** | AuditEvent · SecurityAuditEvent · Reconciliation |

`Receivable` y `Payable` son derivados (`D-DOM-010`, `D-DOM-018`): no se editan a mano. Ninguna projection es autoridad.

## 6.3 · Allocation matrix

| Allocation | Source | Target | Significado | Efecto en Caja | Efecto en comisión | Naturaleza |
|---|---|---|---|---|---|---|
| `InvoiceSaleAllocation` | Invoice emitida | Sale | Qué parte del documento respalda la venta | Ninguno | Ninguno | Documental |
| `InvoiceExpenseAllocation` | Invoice recibida | Expense | Qué parte del documento respalda el gasto | Ninguno | Ninguno | Documental |
| `CollectionSaleAllocation` | Collection | Sale | Qué parte del cobro liquida la venta | El Collection ya movió Caja; la allocation la imputa | Origina comisión (`D-DOM-023`) | Monetaria · liquidación |
| `PaymentExpenseAllocation` | Payment | Expense | Qué parte del pago liquida el gasto | El Payment ya movió Caja | Ninguno | Monetaria · liquidación |
| `PaymentCommissionAllocation` | Payment | SalesCommission | Qué parte del pago liquida la comisión | El Payment ya movió Caja | Convierte comisión generada en pagada (`D-DOM-025`) | Monetaria · liquidación |
| `PaymentTaxAllocation` | Payment | TaxObligation | Qué parte del pago liquida la obligación fiscal | El Payment ya movió Caja | Ninguno | Monetaria · liquidación |

**No existen** `CollectionInvoiceAllocation` ni `PaymentInvoiceAllocation`. La Invoice es documento (`D-DOM-011`): se asigna a hechos económicos, y el dinero liquida la posición del hecho económico, no la del documento. Ninguna baseline vigente dice lo contrario.

## 6.4 · Source of truth matrix

| Concepto | Autoridad sobre | Derivado de | ¿Crea CashMovement? | ¿Cambia verdad financiera? | Corrección |
|---|---|---|---|---|---|
| **Sale** | Realidad económica comercial | — | No | Sí | EconomicAdjustment · cancelación · Command correctivo |
| **Invoice** | Documentación | Sale/Expense vía allocation documental | No | No | Nota de crédito · Command correctivo. Nunca «Editar factura» |
| **Collection** | Settlement de entrada | — | Sí | Sí | MonetaryReversal · Refund |
| **Payment** | Settlement de salida | — | Sí | Sí | MonetaryReversal · Refund de proveedor |
| **CashMovement** | Dinero real | Collection · Payment · Transfer · Adjustment · import | Es el movimiento | Sí | Reversión con hecho correctivo |
| **Receivable / Payable** | — (projection) | Sale/Expense y sus liquidaciones | No | No | Se corrige el hecho de origen |
| **TaxEstimate** | Proyección | Invoices y configuración aplicable | No | No | Recálculo o reemplazo por TaxObligation |
| **TaxObligation** | Obligación confirmada | Presentación del período | No | Sí | Gap **G-3** abierto |
| **AIProposal** | Propuesta | Entrada del canal | No | **Nunca** | Rechazo o versión nueva antes de confirmar |
| **Document / OCR** | Interpretación derivada | StoredBlob | No | No | Reprocesamiento versionado |
| **Observed balance** | Observación externa | Extracto o import | No | No por sí solo | Conciliación o CashAdjustment |
| **Projections** | — | Hechos confirmados | No | No | No aplica: no son autoridad |

## 6.5 · Certainty matrix

| Valor | Eje | Significado | Prohibido |
|---|---|---|---|
| `CONFIRMADO` | Realidad financiera | Hecho material registrado | Presentarlo como proyección |
| `ESTIMADO` | Realidad financiera | Proyección determinista sobre hechos confirmados | Confidence alta/media/baja |
| `PROPUESTO` | Realidad financiera | AIProposal pendiente de confirmación humana | Tratarla como verdad |
| `FC-1` | Forecast | Confirmado con fecha | — |
| `FC-2` | Forecast | Confirmado sin fecha cierta | — |
| `FC-3` | Forecast | Estimación planificada (incluye TaxEstimate) | — |
| `FC-4` | Forecast | Estimación de menor soporte | — |
| AI confidence | Proposal | Confianza del modelo en su propia propuesta | Aplicarla a un resultado determinista |

**Invariante:** ningún cálculo fiscal determinista se presenta con Alta/Media/Baja.

## 6.6 · Permission / authority summary

Resumen navegable; **no sustituye a `CPY-BASE-13`**, que conserva la autoridad y los IDs `D-ARCH-*`.

Roles ADMIN · OPERATOR · SELLER · OWNER. Membership INVITED · ACTIVE · SUSPENDED · DEACTIVATED. El SELLER opera con scope propio y su asociación se resuelve en el Command de activación; el Partner se asocia sin convertirse en User.

Todo cambio sensible incrementa `authorization_version` en la misma transacción e invalida el ActorContext previo; los críticos exigen step-up. Invariante de al menos una Membership ACTIVE con rol ADMIN, validado transaccionalmente. El backend reautoriza toda petición y todo export por fila y por campo, y falla cerrado. Las restricciones de acceso a documentos son un eje propio. Sin permission builder y sin contraseñas gestionadas por ControlPyme.

## 6.7 · Command / material mutation contract

`CONTEXT` → `CAPTURE` → `PREVALIDATION` → `PREVIEW` → `CONFIRMATION` → `PROCESSING` → `COMMIT` → `DETAIL / RESULT`

- Idempotency key por mutación material.
- Todo cambio material invalida el Preview.
- La autorización se revalida en el commit, no sólo al abrir el formulario.
- Commit atómico y AuditEvent en la misma transacción.
- `RESULT_UNKNOWN` se recupera **con la misma key**; nunca se crea un hecho nuevo.
- Sin éxito optimista: el resultado se muestra tras commit y refetch.
- Sin «Guardar» genérico y sin borrador financiero.

No se fijan endpoints concretos: eso pertenece a BASE-13 y a la implementación.

## 6.8 · Cash / Forecast anti-double-count register

**Caja.** Caja actual · comprometida confirmada · libre confirmada · reservas estimadas · libre estimada a 30 días. Cinco cifras distintas y etiquetadas, nunca intercambiables.

**Forecast.** Horizonte de 90 días con cortes 30/60/90, curva única, clases FC-1…FC-4. Sin probabilidad monetaria.

**Reglas de reemplazo — sustituyen, nunca suman:**

| Estimación | Reemplazada por |
|---|---|
| Ocurrencia recurrente estimada | Expense confirmado |
| TaxEstimate | TaxObligation confirmada |
| Comisión potencial | Comisión generada |
| Entrada o salida esperada | CashMovement real al realizarse |

Además: la transferencia consolida a cero pero muestra sus dos patas; clasificar un movimiento existente **no cambia Caja**; un movimiento real sin clasificar sigue siendo Caja real; un saldo observado ausente no es `$ 0`.

## 6.9 · Document / Evidence / Audit register

| Objeto | Qué es | No confundir con |
|---|---|---|
| `StoredBlob` | El binario almacenado | El documento |
| `DocumentReceipt` | La recepción de un archivo por un canal | El blob y el Document |
| `Document` | El documento reconocido | La Invoice |
| `DocumentUnit` | Una unidad lógica dentro de un archivo | El archivo completo |
| OCR / Transcript | Lectura automática | Verdad |
| `InterpretationVersion` | Una lectura interpretada y versionada | La versión correcta por ser la última |
| `ProposalVersion` | Una versión de propuesta de IA | El hecho confirmado |
| `Evidence` | Respaldo de un hecho | El hecho |
| `Reconciliation` | Vínculo entre observación y objeto canónico | Un hecho de dominio |
| `AuditEvent` | Hecho material auditado | Telemetría técnica |
| `SecurityAuditEvent` | Hecho de seguridad | AuditEvent financiero |

El original es inmutable y los derivados son versionados. Duplicado físico ≠ duplicado de receipt ≠ duplicado económico. History contextual ≠ Auditoría global: misma verdad, distinto scope de consulta.

## 6.10 · Surface index

| # | Superficie | Módulo | Contratos | Patrón DS principal | Blockers |
|---|---|---|---|---|---|
| 1 | Inicio / Dashboard | Inicio | SCR-HOME-001 | shell | — |
| 2 | Revisión | Revisión | SCR-REV-001 + SCR-REV-002 + SCR-REV-003 + SCR-REV-004 | review-queue | — |
| 3 | Resumen de Ventas | Ventas | SCR-SAL-001 | page-header | — |
| 4 | Ventas | Ventas | SCR-SAL-002 | worklist | — |
| 5 | Nueva Venta | Ventas | SCR-SAL-003 | form-material | — |
| 6 | Detalle de Venta | Ventas | SCR-SAL-004 | page-header | — |
| 7 | Cuentas por cobrar | Ventas | SCR-REC-001 | worklist | — |
| 8 | Facturas emitidas | Ventas | SCR-INV-SAL-001 | worklist | — |
| 9 | Detalle canónico de Factura | Ventas / Gastos | SCR-INV-SAL-002 + SCR-INV-EXP-002 | page-header | — |
| 10 | Cobros | Ventas | SCR-COL-001 | worklist | — |
| 11 | Registrar Cobro | Ventas | SCR-COL-002 | form-material | — |
| 12 | Detalle de Cobro | Ventas | SCR-COL-003 | page-header | — |
| 13 | Clientes | Ventas | SCR-CUST-001 | worklist | — |
| 14 | Detalle de Cliente | Ventas | SCR-CUST-002 | page-header | — |
| 15 | Resumen de Gastos | Gastos | SCR-EXP-001 | page-header | — |
| 16 | Gastos | Gastos | SCR-EXP-002 | worklist | — |
| 17 | Nuevo Gasto | Gastos | SCR-EXP-003 | form-material | — |
| 18 | Detalle de Gasto | Gastos | SCR-EXP-004 | page-header | — |
| 19 | Cuentas por pagar | Gastos | SCR-PAYABLE-001 | worklist | — |
| 20 | Facturas recibidas | Gastos | SCR-INV-EXP-001 | worklist | — |
| 21 | Pagos | Gastos | SCR-PAY-001 | worklist | — |
| 22 | Registrar Pago | Gastos | SCR-PAY-002 | payment-preview | — |
| 23 | Detalle de Pago | Gastos | SCR-PAY-003 | page-header | — |
| 24 | Recurrentes · Reglas / Ocurrencias | Gastos | SCR-RECUR-001 + SCR-RECUR-002 + entrada SCR-SET-007 | secondary-nav | — |
| 25 | Proveedores | Gastos | SCR-SUP-001 | worklist | — |
| 26 | Detalle de Proveedor | Gastos | SCR-SUP-002 | page-header | — |
| 27 | Resumen de Caja | Caja | SCR-CASH-001 (+ SCR-CASHADJ-001 contextual) | kpi | — |
| 28 | Cuentas financieras | Caja | SCR-ACC-001 + entrada SCR-SET-005 | worklist | — |
| 29 | Detalle de Cuenta | Caja | SCR-ACC-002 | page-header | — |
| 30 | Movimientos | Caja | SCR-CASHMOV-001 | worklist | — |
| 31 | Importar Movimientos | Caja | SCR-CASHMOV-002 | form-material | — |
| 32 | Detalle de Movimiento | Caja | SCR-CASHMOV-003 (+ SCR-CASHADJ-001 contextual) | page-header | — |
| 33 | Transferencias | Caja | SCR-TRF-001 | worklist | — |
| 34 | Registrar Transferencia | Caja | SCR-TRF-002 | form-material | — |
| 35 | Detalle de Transferencia | Caja | SCR-TRF-003 | page-header | — |
| 36 | Conciliación de Cuenta | Caja | SCR-ACCREC-001 | worklist | — |
| 37 | Forecast · Proyección / Entradas / Salidas / Sin fecha | Forecast | SCR-FC-001 + SCR-FC-002 + SCR-FC-003 + SCR-FC-004 | forecast-block | — |
| 38 | Comisiones · Resumen / Pendientes / Pagadas / Por vendedor / Ajustes | Comisiones | SCR-COM-001 + SCR-COM-002 + SCR-COM-003 + SCR-COM-004 + SCR-COM-006 | secondary-nav | — |
| 39 | Detalle de Comisión | Comisiones | SCR-COM-005 | page-header | — |
| 40 | Impuestos · Resumen / Estimaciones / Obligaciones / Pagos | Impuestos | SCR-TAX-001 + SCR-TAX-002 + SCR-TAX-003 + SCR-TAX-005 | secondary-nav | G-1 · G-2 · G-3 |
| 41 | Detalle de Obligación fiscal | Impuestos | SCR-TAX-004 | page-header | G-1 · G-2 · G-3 |
| 42 | Socios · Resumen / Retiros / Socios | Socios | SCR-PART-001 + SCR-WITH-001 + SCR-PART-002 | secondary-nav | — |
| 43 | Detalle de Retiro | Socios | SCR-WITH-002 | page-header | — |
| 44 | Detalle de Socio | Socios | SCR-PART-003 | page-header | — |
| 45 | Documentos · Todos / Sin vincular / Incidencias | Documentos | SCR-DOC-001 + SCR-DOC-002 + SCR-DOC-003 | secondary-nav | — |
| 46 | Detalle de Documento | Documentos | SCR-DOC-004 | page-header | — |
| 47 | Empresa | Configuración | SCR-SET-001 | page-header | — |
| 48 | Fiscal / IVA | Configuración | SCR-SET-002 | page-header | G-2 |
| 49 | Usuarios y acceso | Configuración | SCR-SET-003 | page-header | — |
| 50 | Vendedores | Configuración | SCR-SET-004 | worklist | — |
| 51 | Categorías | Configuración | SCR-SET-006 | worklist | — |
| 52 | Auditoría global | Auditoría | NEW-UX-AUD-001 + `NEW-UX-AUD-001` | worklist | G-4 · G-5 · G-6 · G-7 |

## 6.11 · Implementation readiness

**Puede avanzar ya:** baseline de producto cerrada; cobertura de diseño cerrada; sistema visual listo; el trabajo de backend y dominio puede continuar; los issues de frontend pueden refinarse desde la Design Baseline y el YAML de trazabilidad.

**No puede declararse Ready:**

- Los issues fiscales afectados por **G-1, G-2 y G-3** —replacement de estimaciones, identidad del concepto fiscal/período y corrección de TaxObligation confirmada— hasta cerrar esos gaps. Afecta a #40, #41, #48 y a la parte fiscal del Forecast.
- Los issues afectados por **G-4 … G-7** deben incluir la deuda o una dependencia explícita según la Definition of Ready de `CPY-BASE-14`. Afecta a #52 y al export.

Los blockers no se ocultan en notas: viajan en el campo de dependencias del issue.

## 6.12 · Relación con GitHub

Este Master no crea issues. Su uso posterior:

1. `CPY-MASTER-SOURCE v1.0` da el estado canónico y la precedencia.
2. Los **BASE IDs** (`D-*`, `R-*`, `ST-*`, `FLW-*`, `INV-*`, `D-ARCH-*`, `D-PLAN-*`) se citan en `Baseline references` de cada issue.
3. `CPY-DESIGN-TRACEABILITY v1.0` aporta superficie, SCR, componentes DS, estados, acciones, roles, responsive y gaps de cada issue de frontend.
4. `quality/requirements-map.yml` enlaza requisito → issue → test.
5. Epics e issues referencian **sólo los fragmentos relevantes**: copiar el Master entero en un issue es un antipatrón.
6. Los criterios de aceptación citan IDs, no párrafos.
7. La trazabilidad del PR cierra el ciclo contra el requirements map.

---

# PARTE VII — MANIFIESTO DE INTEGRIDAD DOCUMENTAL

_Heredado de `CPY-MASTER-SOURCE v0.1`, donde figuraba como Parte III. Contenido sin cambios._

Los siguientes hashes SHA-256 corresponden a los archivos fuente utilizados para construir esta consolidación. Sirven únicamente para verificar que el contenido incorporado procede de esas versiones y no cambian la semántica funcional.

| ID | Archivo | SHA-256 | Líneas | Bytes |
|---|---|---|---:|---:|
| CPY-BASE-01 v0.1 | `01_alcance_limites_actores_definicion_funcional_v0.1.md` | `571837dc485bc0df75662d4bc0a6a988c8ab5759b6e1a5c23ad605600b26c2ac` | 248 | 7749 |
| CPY-BASE-02 v0.1 | `02_modelo_conceptual_lenguaje_dominio_v0.1.md` | `803ec50c0a53d1caa56cb5789db033a56bbe87d893a98f8004a074d85936363e` | 1011 | 29035 |
| CPY-BASE-03 v0.1 | `03_reglas_financieras_v0.1.md` | `fff4e66f831866c0a4fa3353acdb1d9ab278b8f6f657139ef5948a727ad40646` | 1449 | 43466 |
| CPY-BASE-04 v0.1 | `04_estados_y_transiciones_v0.1.md` | `8d93f24642e9ee2897e239d80a04f02616d907aeff0b69e1fba57006c3c32e82` | 1483 | 33695 |
| CPY-BASE-05 v0.1 | `05_flujos_end_to_end_v0.1.md` | `57f5b7333df671fcce79fb78d4066d8c0673bc8e609dedc28994bd497e644baf` | 1467 | 33025 |
| CPY-BASE-06 v0.1 | `06_excepciones_y_casos_conflictivos_v0.1.md` | `87b8228ca3972c4aaf754e3063905d4d6eb81796a4480c0cfc777dca9e8676d9` | 1586 | 38298 |
| CPY-BASE-07 v0.1 | `07_caja_conciliacion_forecast_v0.1.md` | `2e0f8af2fc9ce01dd4fc1e435395ce28f7e87350f1449fe4a55145b1b4e3c662` | 1462 | 34657 |
| CPY-BASE-08 v0.1 | `08_arquitectura_informacion_navegacion_v0.1.md` | `d605bffd9dfd8359730fd1bc6f9f5fe2544d50df6ee0400bd005f60e4f59fde0` | 1682 | 28142 |
| CPY-BASE-09 v0.1 | `09_especificacion_pantallas_interacciones_web_v0.1.md` | `719197bfa9523682c0c04c04907827272ceb5e9dafbf6316572861c50b9bc89e` | 3128 | 76087 |
| CPY-BASE-10 v0.1 | `10_whatsapp_v0.1.md` | `913ff0d1cc4e0f97d1195f702b7058d5a2ff8cec754d23ba22f65a90623e0348` | 2018 | 56500 |
| CPY-BASE-11 v0.1 | `11_ia_politicas_confianza_v0.1.md` | `3e290972af5dc18e17c1a9572bbf9567b2910a8662661ce9d0404f22c96cf3d3` | 872 | 30076 |
| CPY-BASE-12 v0.1 | `12_auditoria_documentos_evidencia_v0.1.md` | `461a388c70dfa2b0a1a838f0b4932648463390c9c65fe69ac0d04f9453f6a398` | 819 | 27049 |
| CPY-BASE-13 v0.1 | `13_requisitos_no_funcionales_arquitectura_tecnica_v0.1.md` | `85374fefebfdfd1501146bac72bfa51f626d473648c444728f4b19dacdab4332` | 3991 | 102883 |
| CPY-BASE-14 v0.2 | `14_roadmap_github_backlog_plan_implementacion_v0.2.md` | `6f179881ad562deaa2f9d6708bee1857a5e5978adb4e5947d2fbe33ff47d3569` | 2035 | 72349 |
| CPY-DESIGN-BASELINE v0.1 | `CPY-DESIGN-BASELINE_v0.1.md` | `b1cdaeb3e92c156fa4a220397b7451073420d706df0970ec04d64055712c9762` | 903 | 48337 |

## Instrucción de mantenimiento

A partir de este archivo, cualquier nueva decisión aprobada debe registrarse primero en su artefacto lógico correspondiente y luego incorporarse a una nueva versión de `CPY-MASTER-SOURCE`, manteniendo el historial de cambios. No sobrescribir silenciosamente decisiones anteriores.


### Fuentes añadidas en la consolidación v1.0

| ID | Origen | Estado |
|---|---|---|
| CPY-DESIGN-BASELINE v1.0 | `CPY-DESIGN-BASELINE_v1.0.md` | incorporada íntegra en la Parte II |
| CPY-DESIGN-TRACEABILITY v1.0 | `CPY-DESIGN-TRACEABILITY_v1.0.yml` | incorporada íntegra en la Parte III |
| Design System v1.5 | `ds-catalog.js` | manifest textual en la Parte IV; bundle HTML externo |
| Screen Coverage Matrix v2 | `coverage-matrix.js` | consolidada en las Partes II, III y VI |
| B1 · B2 · B3 · B4 | bundles HTML | decision register en la Parte V; bundles externos |

Los bundles HTML de los prototipos y del Design System permanecen como **referencias visuales externas** y no se incrustan binariamente.

---

# PARTE VIII — MASTER CONSOLIDATION CONFLICT

Contradicciones reales detectadas entre fuentes. Sólo se cierran las que una decisión posterior ya había resuelto.

| # | Fuentes | Tema | Diferencia | Resolución | Impacto |
|---|---|---|---|---|---|
| 1 | `CPY-MASTER-SOURCE v0.1` (encabezado) vs B1 | Gap UX de recurrentes | El v0.1 declara abierto el comportamiento al editar una regla recurrente con ocurrencias futuras persistidas | **Cerrado por B1**: la regla versionable ya estaba decidida y aprobada | Ninguno. El texto del v0.1 queda superado |
| 2 | `CPY-DESIGN-BASELINE v0.1` vs `NEW-UX-AUD-001` | Auditoría global | El v0.1 la declara gap y luego resuelta mediante `NEW-UX-AUD-001` | **Cerrado**; B4 completa la cobertura visual en la superficie #52 | Ninguno |

| 3 | `CPY-BASE-13` (`D-ARCH-349/350`) vs Design Baseline v1.0 / B3 | Nombre del contador de invalidación de acceso | Nivel 1 usa `authorization_version`; B3 había usado `access_version` para la misma semántica | **Cerrado por precedencia**: Design/B3 se normaliza a `authorization_version`; incremento monotónico e invalidación del ActorContext no cambian | Ninguno |

**Sin conflicto abierto entre Nivel 1 y Nivel 2.** La Design Baseline v1.0 no redefine ninguna regla financiera, de dominio, de estados, de permisos ni de arquitectura: cuando el diseño encontró una regla sin cerrar, la declaró como gap (G-1…G-7) en lugar de resolverla visualmente.

---

# PARTE IX — CONSISTENCY CHECKS

| Verificación | Resultado |
|---|---|
| `CPY-BASE-14` vigente = v0.2 | ✅ única versión incorporada |
| BASE-14 v0.1 como vigente | ✅ ausente |
| Design Baseline vigente = v1.0 | ✅ |
| Design Baseline v0.1 = superseded | ✅ retirada como contenido vigente; queda índice histórico |
| 52 superficies | ✅ |
| 80 contratos `SCR-*` | ✅ |
| 11 contextos non-route | ✅ |
| `NEW-UX-AUD-001` como contrato adicional, no `SCR-*` | ✅ |
| `A 52 · B 0 · C 0` | ✅ |
| Design System v1.5 · 73 componentes | ✅ |
| B1–B4 `FROZEN` | ✅ |
| G-1…G-7 abiertos | ✅ |
| G-8 · G-9 cerrados | ✅ |
| G-1/G-2/G-3 blockers fiscales | ✅ declarados en §5 y §6.11 |
| `temporal-series-diff` deferred | ✅ |
| `replacement-reference` rejected | ✅ |
| `CollectionInvoiceAllocation` ausente | ✅ declarado inexistente en §6.3 |
| `PaymentInvoiceAllocation` ausente | ✅ declarado inexistente en §6.3 |
| `TaxEstimate ≠ TaxObligation` | ✅ |
| `Document ≠ Invoice` | ✅ `D-DOM-013` |
| `AIProposal ≠ verdad financiera` | ✅ |
| `SecurityAuditEvent ≠ AuditEvent financiero` | ✅ |
| `projection ≠ source of truth` | ✅ |

## Verificación de IDs

Ningún ID normativo ha sido renumerado, modificado ni creado. Se preservan íntegros `D-*`, `R-*`, `ST-*`, `FLW-*`, `INV-*`, `D-ARCH-*`, `D-PLAN-*`, `SCR-*`, `D-UI-*` y `UI-ACT-*`. La numeración de partes y secciones de este Master es **editorial**, no normativa, y no debe citarse como identificador en issues.

---

## Instrucción de mantenimiento

Cualquier decisión nueva se registra primero en su artefacto lógico y después se incorpora a una versión nueva de `CPY-MASTER-SOURCE`, conservando el historial. No se sobrescriben decisiones anteriores en silencio.

`CPY-MASTER-SOURCE v1.0 · CANONICAL`
`READY FOR IMPLEMENTATION BACKLOG RECONCILIATION`
