nio separadas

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

##  