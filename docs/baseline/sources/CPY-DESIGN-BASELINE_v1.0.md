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
