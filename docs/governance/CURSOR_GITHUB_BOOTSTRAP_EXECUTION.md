# ControlPyme AI — Cursor GitHub Bootstrap Execution Contract

**Status:** EXECUTION CONTRACT  
**Authority:** CPY-BASE-14 v0.1; `docs/governance/GITHUB_BOOTSTRAP.md`  
**Repository:** `lagartoJuancho/controlpyme-ai`  
**Default branch:** `develop`  
**Bootstrap branch:** `bootstrap/github-governance`  
**Related Epic:** `EP-14-001` / issue #1

Este contrato existe para materializar en GitHub la configuración administrativa que no expone la integración de ChatGPT. No autoriza decisiones de producto, finanzas, arquitectura ni implementación. Cursor debe ejecutar exactamente el manifiesto y detenerse ante cualquier contradicción material.

## 1. Objetivo observable

Al finalizar correctamente:

1. existen exactamente los Milestones canónicos `M0`…`M9` en el repositorio;
2. existe un GitHub Project de usuario llamado **`ControlPyme AI — MVP Delivery`** vinculado a `lagartoJuancho/controlpyme-ai`;
3. el Project expone los fields requeridos por D-PLAN-043;
4. `Status` tiene exactamente los estados canónicos;
5. los issues #1…#7 están incorporados al Project y asociados a M0;
6. no se crea ningún issue funcional nuevo ni se modifica código de producto;
7. la ejecución deja evidencia verificable para cerrar el GitHub Bootstrap.

## 2. Reglas de autoridad

- CPY-BASE-01…14 v0.1 sigue siendo la autoridad.
- Este archivo solo decide detalles de materialización de GitHub que no cambian semántica de producto.
- No renombrar IDs `M*` ni `EP-14-*`.
- No inventar campos, labels, estados, prioridades, riesgos, fechas, estimates o automatizaciones adicionales.
- No crear sprints ni due dates.
- `Estimate` permanece **inactivo** hasta una política explícita futura.
- No crear labels por baseline ID.
- Si existe una configuración previa compatible, reutilizarla; no duplicarla.
- Si existe una configuración previa incompatible, **STOP — GITHUB BOOTSTRAP CONFLICT** y reportar diferencia exacta. No corregir silenciosamente.

## 3. Preflight obligatorio

Ejecutar desde el checkout local del repositorio:

```bash
gh --version
gh auth status
gh repo view lagartoJuancho/controlpyme-ai --json nameWithOwner,viewerPermission,hasProjectsEnabled
```

Requisitos:

- repositorio correcto;
- autenticación GitHub válida;
- permiso suficiente para escribir Issues/Milestones;
- GitHub Projects habilitado;
- token con scope `project` para Projects v2.

Si falta el scope de Projects:

```bash
gh auth refresh -s project
```

Si la autenticación requiere intervención humana, detenerse y reportar el comando exacto requerido. No cambiar de cuenta silenciosamente.

## 4. Milestones canónicos

Crear solo si no existe un milestone abierto o cerrado con el mismo título exacto.

| ID | Title exacto | Description |
|---|---|---|
| M0 | `M0 — Engineering Foundation` | Paved path seguro, tenant-aware, auditable e idempotente para implementar el primer Command financiero. |
| M1 | `M1 — Commercial & Cash-In Core` | Primer ciclo financiero completo de ingresos: Sale → CxC → Collection → CashMovement → Commission, sin depender de Invoice. |
| M2 | `M2 — Expense & Cash-Out Core` | Representación manual completa de salidas, obligaciones, Payment, Transfer y PartnerWithdrawal. |
| M3 | `M3 — Documents, Invoices & Reconciliation` | Documentos, Invoice y conciliación documental sin confundir evento económico, documento y dinero. |
| M4 | `M4 — Imports, Bank-First & Account Reconciliation` | Imports, CashMovement bank-first, clasificación posterior y conciliación de cuentas. |
| M5 | `M5 — Financial Corrections & Edge Cases` | Correcciones, refunds, reversals y duplicados preservando historia y trazabilidad. |
| M6 | `M6 — Obligations, Planning & Management View` | Recurring expenses, Tax, comisiones, Forecast, Dashboard, Review y gestión de obligaciones. |
| M7 | `M7 — AI-Assisted Operations` | IA asistiva sobre Commands/Queries estabilizados, sin autoridad financiera. |
| M8 | `M8 — WhatsApp Channel` | WhatsApp como adapter confiable del mismo dominio y de las mismas reglas de autoridad. |
| M9 | `M9 — MVP Production Readiness` | Design acceptance, observabilidad, seguridad, DR, performance y release gate del MVP. |

No configurar `due_on`.

Patrón idempotente permitido:

```bash
gh api --paginate repos/lagartoJuancho/controlpyme-ai/milestones?state=all

gh api -X POST repos/lagartoJuancho/controlpyme-ai/milestones \
  -f title='M0 — Engineering Foundation' \
  -f state='open' \
  -f description='Paved path seguro, tenant-aware, auditable e idempotente para implementar el primer Command financiero.'
```

Repetir para M1…M9 únicamente después de verificar ausencia por título exacto.

## 5. GitHub Project

### 5.1 Identidad

Owner: `lagartoJuancho`  
Title exacto: `ControlPyme AI — MVP Delivery`  
Visibility: `PRIVATE`

Buscar antes de crear:

```bash
gh project list --owner lagartoJuancho --format json
```

Si no existe el título exacto:

```bash
gh project create --owner lagartoJuancho --title 'ControlPyme AI — MVP Delivery'
```

Guardar `PROJECT_NUMBER` y `PROJECT_ID` desde la salida/API. No asumir que el número es `1`.

Configurar privado y vincular el repositorio:

```bash
gh project edit "$PROJECT_NUMBER" --owner lagartoJuancho --visibility PRIVATE
gh project link "$PROJECT_NUMBER" --owner lagartoJuancho --repo controlpyme-ai
```

### 5.2 Fields requeridos

D-PLAN-043 exige:

| Field | Materialización |
|---|---|
| Status | built-in single-select, opciones canónicas exactas |
| Milestone | built-in issue Milestone property; usar los milestones M0…M9 |
| Epic | custom `TEXT` |
| Priority | custom `SINGLE_SELECT` |
| Risk | custom `SINGLE_SELECT` |
| Owner | built-in Assignees/owner identity |
| Estimate | **NO CREAR todavía** |

No crear un segundo custom field llamado `Milestone` ni `Owner` si el Project ya expone las propiedades built-in correspondientes.

### 5.3 Status exacto

Opciones exactas y en este orden:

```text
Draft
Ready
In Progress
In Review
Blocked
Done
```

El Project recién creado trae un `Status` built-in. Reconfigurarlo antes de agregar #1…#7.

Usar `gh project field-list` para resolver el `Status` field ID y `gh api graphql` con `updateProjectV2Field` para sustituir las opciones. No crear un segundo `Status`.

La operación debe preservar IDs de opciones existentes solo si ya existe una configuración canónica equivalente. Si el Project está vacío y tiene los defaults de GitHub, puede reemplazarlos por las seis opciones canónicas.

No asignar significado financiero a colores; el color de una opción es solo presentación GitHub.

### 5.4 Epic

Crear solo si no existe:

```bash
gh project field-create "$PROJECT_NUMBER" --owner lagartoJuancho \
  --name 'Epic' --data-type TEXT
```

Valor: semantic ID estable, por ejemplo `EP-14-001`.

### 5.5 Priority

Crear solo si no existe:

```bash
gh project field-create "$PROJECT_NUMBER" --owner lagartoJuancho \
  --name 'Priority' --data-type SINGLE_SELECT \
  --single-select-options 'P0,P1,P2,P3'
```

### 5.6 Risk

Crear solo si no existe:

```bash
gh project field-create "$PROJECT_NUMBER" --owner lagartoJuancho \
  --name 'Risk' --data-type SINGLE_SELECT \
  --single-select-options 'Critical,High,Normal,Low'
```

### 5.7 Estimate

No crearlo. La baseline dice que se activa únicamente cuando exista una política explícita de estimación.

## 6. Incorporar las Epics M0 existentes

Issues reales ya creados:

```text
#1 EP-14-001
#2 EP-14-002
#3 EP-14-003
#4 EP-14-004
#5 EP-14-005
#6 EP-14-006
#7 EP-14-007
```

Agregar cada issue al Project mediante su URL si aún no está presente:

```bash
gh project item-add "$PROJECT_NUMBER" --owner lagartoJuancho \
  --url 'https://github.com/lagartoJuancho/controlpyme-ai/issues/1'
```

Repetir para #2…#7 de forma idempotente.

### 6.1 Milestone nativo

Asignar `M0 — Engineering Foundation` a #1…#7 mediante el milestone number resuelto por API. No asumir el número.

### 6.2 Epic field

Configurar:

| Issue | Epic |
|---|---|
| #1 | `EP-14-001` |
| #2 | `EP-14-002` |
| #3 | `EP-14-003` |
| #4 | `EP-14-004` |
| #5 | `EP-14-005` |
| #6 | `EP-14-006` |
| #7 | `EP-14-007` |

Usar `gh project item-edit ... --field 'Epic' --value 'EP-14-NNN'` o IDs GraphQL resueltos dinámicamente.

### 6.3 Status inicial

- #1 → `In Progress` mientras el GitHub Bootstrap siga abierto.
- #2…#7 → `Draft` hasta que sus child issues cumplan Definition of Ready y el Epic correspondiente sea activado según dependencias.

No marcar #2…#7 `Ready` solo porque la Epic esté definida.

### 6.4 Priority, Risk y Owner

No inferir valores durante este bootstrap. Dejarlos sin valor salvo que exista metadata explícita ya aprobada en el issue o en una fuente canónica concreta. La ausencia de valor en una Epic no convierte sus futuros child issues en Ready.

## 7. Views

CPY-BASE-14 no fija un conjunto obligatorio de Project Views. Por lo tanto:

- no crear views adicionales como decisión implícita;
- conservar las views default de GitHub;
- una futura view de ejecución puede añadirse como cambio de governance, sin alterar el modelo canónico.

## 8. Verificación obligatoria

Ejecutar y capturar salida saneada:

```bash
gh api --paginate repos/lagartoJuancho/controlpyme-ai/milestones?state=all
gh project list --owner lagartoJuancho --format json
gh project view "$PROJECT_NUMBER" --owner lagartoJuancho --format json
gh project field-list "$PROJECT_NUMBER" --owner lagartoJuancho --format json
gh project item-list "$PROJECT_NUMBER" --owner lagartoJuancho --format json
```

Verificar explícitamente:

- milestones M0…M9: 10/10, títulos exactos, sin due dates inventadas;
- Project title exacto y privado;
- repo vinculado;
- Status: 6/6 exactos;
- Epic field existe y es TEXT;
- Priority: 4/4 exactos;
- Risk: 4/4 exactos;
- Estimate ausente;
- #1…#7 presentes una sola vez;
- #1…#7 con milestone M0;
- Epic values correctos;
- #1 In Progress;
- #2…#7 Draft.

## 9. Evidencia y cierre

Al completar, Cursor debe reportar en su respuesta final:

```text
GITHUB BOOTSTRAP ADMIN MATERIALIZATION
Milestones: PASS/FAIL — 10/10
Project: PASS/FAIL — <URL>
Status: PASS/FAIL — 6/6
Epic field: PASS/FAIL
Priority: PASS/FAIL — 4/4
Risk: PASS/FAIL — 4/4
Estimate absent: PASS/FAIL
M0 Epics in Project: PASS/FAIL — 7/7
M0 native milestone assigned: PASS/FAIL — 7/7
Conflicts/deviations: NONE | <exact list>
```

Además debe añadir evidencia durable al PR #8 mediante comentario o actualización del documento de bootstrap, sin modificar código de producto.

## 10. Condiciones de STOP

Detenerse sin improvisar ante cualquiera de estos casos:

- cuenta GitHub autenticada distinta de la esperada y sin acceso inequívoco;
- Project exacto preexistente con configuración incompatible;
- milestone exacto duplicado o semanticamente contradictorio;
- campo exacto preexistente con tipo incompatible;
- necesidad de borrar Project/items/issues para continuar;
- necesidad de inventar prioridad, riesgo, owner, estimate, fecha o semántica no definida;
- una operación administrativa requeriría cambiar la baseline.

Formato:

```text
STOP — GITHUB BOOTSTRAP CONFLICT
Observed: ...
Expected: ...
Safe next action: ...
```

No hay autorización para implementar EP-14-002 ni ningún código de producto dentro de esta ejecución.
