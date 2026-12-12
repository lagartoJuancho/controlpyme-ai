# ControlPyme · Design System

> Versión 2.0 · diciembre 2026 · aplica a `apps/web`
>
> Fuente de verdad del sistema visual y de interacción de la app. Los tokens viven en
> `apps/web/src/app.css` (`@theme` de Tailwind v4) y los componentes en
> `apps/web/src/components/ui/` (se importan siempre desde `components/ui/index.js`).
> El catálogo histórico v1.5 (`design-system/src/ds-catalog.js`) sigue siendo la referencia
> funcional de dominio; este documento define **cómo se ve y cómo se usa** la interfaz.

---

## 1. Personalidad

ControlPyme es el **copiloto financiero diario del dueño de una pyme argentina**. No es un
ERP ni una planilla: es la pantalla que se abre a la mañana para saber cuánta plata hay, qué
falta cobrar y qué hay que decidir hoy.

La estética es **editorial-financiera, cálida y precisa**: el oficio de Linear, Mercury o
Stripe (jerarquía clara, cifras que se leen de un vistazo, nada de ruido) con la calidez de
la familia Woosh (papel cálido en lugar de gris frío, tinta carbón en lugar de negro plano,
un violeta con intención).

| Somos                                      | No somos                                    |
| ------------------------------------------ | ------------------------------------------- |
| Cálidos: papel, bordes arena, sombras café | Fríos: grises azulados, sombras negras      |
| Precisos: cifras tabulares, alineadas      | Decorativos: gradientes, íconos de colores  |
| Serenos: un acento, usado con intención    | Ruidosos: todo violeta, todo en negrita     |
| Directos: voseo, frases cortas             | Burocráticos: "Por favor, sírvase ingresar" |

### Principios

1. **La cifra primero.** El número importante es lo más grande de la pantalla. Etiquetas
   chicas en mayúsculas, valores grandes en 600–700 con tracking negativo.
2. **Un solo acento.** El violeta `#6A4DFF` marca la acción principal, el foco, el ítem
   activo y la selección. Nada más se pinta de violeta.
3. **Semántica financiera, siempre la misma.** Esmeralda = entra / cobrado / positivo.
   Ámbar = pendiente / en cartera. Terracota = sale / anulado / vencido / destructivo.
   Neutro = borrador / inactivo. Un color nunca cambia de significado entre pantallas.
4. **Cero controles nativos que rompan la experiencia.** Nada de `<select>` del sistema
   operativo, `window.confirm` ni `alert`. Todo control abre dentro del lenguaje visual.
5. **Decir qué va a pasar.** Antes de guardar, el formulario muestra el efecto (Neto + IVA =
   Total, "Entra en caja $ X", "Queda en cartera"). Después, un toast confirma.
6. **Respirar.** Filas de tabla de 44–48 px, secciones con aire, drawers con grupos. Densidad
   solo donde hay muchas columnas (`Table compact`).

---

## 2. Tokens

Todos los tokens se declaran en `@theme` y generan utilidades de Tailwind
(`bg-paper`, `text-ink-3`, `border-line`, `shadow-md`, `text-micro`, `animate-drawer-in`…).
**Regla dura: en componentes y pantallas no se escriben colores hex.** Si falta un valor, se
agrega como token acá y en `app.css`.

### 2.1 Color

#### Papel y superficies

| Token                    | Hex       | Utilidad            | Uso                                        |
| ------------------------ | --------- | ------------------- | ------------------------------------------ |
| `--color-paper`          | `#F8F5EF` | `bg-paper`          | Fondo de la app                            |
| `--color-paper-deep`     | `#EFEBE4` | `bg-paper-deep`     | Sidebar, pista del SegmentedControl        |
| `--color-surface`        | `#FFFFFF` | `bg-surface`        | Cards, tablas, drawers, menús              |
| `--color-surface-sunken` | `#FBF9F5` | `bg-surface-sunken` | Encabezado de tabla, resúmenes, EmptyState |
| `--color-surface-hover`  | `#F7F4EE` | `bg-surface-hover`  | Hover de filas e ítems                     |

#### Líneas (bordes cálidos)

| Token                 | Hex       | Uso                                                   |
| --------------------- | --------- | ----------------------------------------------------- |
| `--color-line-soft`   | `#EFE9DF` | Separadores internos, filas de tabla                  |
| `--color-line`        | `#E6DFD3` | Borde de cards, tablas, drawers                       |
| `--color-line-strong` | `#DDD5C7` | Borde de controles (inputs, Select, botón secundario) |
| `--color-line-hover`  | `#C9BFAE` | Hover de controles                                    |

#### Tinta (texto)

| Token                 | Hex       | Uso                                                  | Contraste sobre papel |
| --------------------- | --------- | ---------------------------------------------------- | --------------------- |
| `--color-ink`         | `#161412` | Títulos, cifras, texto principal                     | 17:1                  |
| `--color-ink-2`       | `#3D3833` | Texto de cuerpo secundario, labels de campo          | 10:1                  |
| `--color-ink-3`       | `#6E665D` | Descripciones, micro-etiquetas, encabezados de tabla | 5.2:1 (AA)            |
| `--color-ink-4`       | `#9A9187` | Placeholder, íconos decorativos, deshabilitado       | 2.9:1 (solo no-texto) |
| `--color-ink-inverse` | `#F8F5EF` | Texto sobre superficies `bg-ink`                     | —                     |

`ink-4` **nunca** se usa para texto que haya que leer: solo placeholders e íconos.

#### Acento Woosh

| Token                    | Hex       | Uso                                             |
| ------------------------ | --------- | ----------------------------------------------- |
| `--color-accent`         | `#6A4DFF` | CTA primario, foco, indicador activo, checkmark |
| `--color-accent-hover`   | `#5B3FF0` | Hover del CTA                                   |
| `--color-accent-pressed` | `#4A31D1` | Pressed del CTA                                 |
| `--color-accent-ink`     | `#4A31D1` | Texto violeta (links, badge info)               |
| `--color-accent-soft`    | `#EEEAFF` | Pill seleccionada, ícono de KPI acento          |
| `--color-accent-tint`    | `#F6F4FF` | Opción activa en menús, ítem activo secundario  |
| `--color-accent-line`    | `#D4CBFF` | Borde de Callout y Badge info                   |

Blanco sobre `accent` = 5.1:1 (AA).

#### Semántica financiera

| Rol      | Texto               | Fondo     | Borde     | Significado                                      |
| -------- | ------------------- | --------- | --------- | ------------------------------------------------ |
| positive | `#0F7A55` esmeralda | `#E3F3EB` | `#BFE3D1` | Cobrado, pagado, ingreso, activo                 |
| pending  | `#A15C07` ámbar     | `#FCF1DE` | `#F1D9AE` | Pendiente, en cartera, por cobrar/pagar          |
| negative | `#B4412B` terracota | `#FBE9E4` | `#F0C9BE` | Anulado, rechazado, egreso, vencido, destructivo |
| neutral  | `#5E574F`           | `#F1EDE6` | `#E2DBCF` | Borrador, inactivo, sin estado                   |

Utilidades: `text-positive`, `bg-positive-soft`, `border-positive-line` (ídem `pending`,
`negative`, `neutral`). El botón destructivo usa además `negative-hover` (`#9F3823`) y
`negative-pressed` (`#8A301E`). Todos los pares texto/fondo cumplen AA (≥ 4.5:1).

### 2.2 Tipografía

Familia: **Figtree** (400, 500, 600, 700) con `ui-sans-serif` de respaldo.
`font-variant-numeric: tabular-nums` es global para `table`, `.amount`, `time`, inputs de
fecha y de monto; en el resto se aplica con `tabular-nums`.

| Token / utilidad | Tamaño / alto | Tracking | Peso típico | Uso                                               |
| ---------------- | ------------- | -------- | ----------- | ------------------------------------------------- |
| `text-micro`     | 11 / 16       | +0.08em  | 600, MAYÚS  | Micro-etiquetas: label de KPI, grupo de nav, `th` |
| `text-caption`   | 12 / 18       | —        | 500–600     | Badges, descripciones de opción, tooltips         |
| `text-body-sm`   | 13 / 20       | —        | 400–600     | Labels de campo, hints, celdas compactas          |
| `text-body`      | 14 / 22       | —        | 400–600     | Texto base, controles, celdas                     |
| `text-title-sm`  | 16 / 24       | −0.01em  | 600         | Título de SectionCard / sección                   |
| `text-title`     | 18 / 26       | −0.015em | 600         | Título de Drawer, importes destacados en listas   |
| `text-figure`    | 24 / 30       | −0.025em | 600         | Valor de KpiCard                                  |
| `text-display`   | 28 / 34       | −0.025em | 600         | Reservado: el h1 está en la top bar               |
| `text-figure-lg` | 36 / 40       | −0.035em | 600–700     | Cifra héroe (Caja total)                          |

Reglas:

- Micro-etiquetas siempre en mayúsculas por CSS (`uppercase`), nunca escritas en mayúsculas
  en el texto (los lectores de pantalla y los tests leen el texto real).
- Un título por pantalla: el `h1` de la top bar. Los bloques usan `h2`.
- Montos: `whitespace-nowrap` para que `$` no quede separado de la cifra.

### 2.3 Espaciado

Escala base de Tailwind (4 px). Valores de layout acordados:

| Contexto                             | Valor                                      |
| ------------------------------------ | ------------------------------------------ |
| Padding de página                    | 32 px desktop, 16 mobile (`px-8` / `px-4`) |
| Separación entre bloques de pantalla | 20–24 px (`gap-5` / `gap-6`)               |
| Padding de card / SectionCard        | 20 px (`p-5`)                              |
| Padding de drawer                    | 24 px (`px-6 py-6`)                        |
| Separación entre secciones de form   | 20 px                                      |
| Separación entre campos              | 14 px                                      |
| Label → control                      | 6 px                                       |
| Celda de tabla (normal / compacta)   | 12 px / 10 px vertical                     |

### 2.4 Radios

| Token / utilidad | Valor | Uso                                         |
| ---------------- | ----- | ------------------------------------------- |
| `rounded-sm`     | 6 px  | Checkbox                                    |
| `rounded-md`     | 8 px  | Botón `sm`, chips de ícono, tooltips        |
| `rounded-lg`     | 10 px | Botones, inputs, Select, ítems de menú      |
| `rounded-xl`     | 14 px | Menús, notices, resúmenes, SegmentedControl |
| `rounded-2xl`    | 18 px | Cards, tablas, drawers, diálogos            |
| `rounded-full`   | —     | Badges, pills, contadores                   |

### 2.5 Sombras

Sombras cálidas (tinte café `rgb(61 44 24)`), nunca negras.

| Token          | Uso                                            |
| -------------- | ---------------------------------------------- |
| `shadow-xs`    | Cards, tablas, controles en reposo             |
| `shadow-sm`    | Botón primario, ítem activo de navegación      |
| `shadow-md`    | Card héroe, toasts, login                      |
| `shadow-lg`    | Drawer, menú del Select, diálogo, menú "Nuevo" |
| `shadow-focus` | Anillo de foco: 3 px violeta al 22 %           |

### 2.6 Motion

| Token                 | Duración / curva                 | Uso                     |
| --------------------- | -------------------------------- | ----------------------- |
| `ease-out-soft`       | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Curva por defecto       |
| `animate-fade-in`     | 160 ms                           | Overlays, tooltips      |
| `animate-pop-in`      | 140 ms, sube 4 px y escala 0.98  | Menús (Select, "Nuevo") |
| `animate-drawer-in`   | 240 ms, desliza 24 px            | Drawer                  |
| `animate-dialog-in`   | 200 ms                           | ConfirmDialog           |
| `animate-toast-in`    | 220 ms                           | Toasts                  |
| Transiciones de color | 120–150 ms                       | Hover, foco, selección  |
| Chevron del Select    | 200 ms, rota 180°                | Abrir / cerrar          |

`prefers-reduced-motion: reduce` anula animaciones y transiciones (regla global en `app.css`).

---

## 3. Componentes

Todos se importan desde `apps/web/src/components/ui/index.js`.

### Button

`variant`: `primary` · `secondary` · `ghost` · `danger` · `danger-ghost`. `size`: `md` (40 px)
· `sm` (32 px). `icon` (lucide, a la izquierda), `pending` (spinner + deshabilitado).

- **Usar** `primary` para la única acción principal de una vista o formulario.
- `secondary` para la alternativa ("Registrar pago" junto a "Nuevo gasto", "Cancelar").
- `danger` solo para la confirmación final de algo destructivo (dentro de un drawer o diálogo).
- `danger-ghost` para iniciar una acción destructiva desde la vista ("Descartar").
- **No usar** dos `primary` juntos. No usar `danger` como primer clic: primero se confirma.

### IconButton

Acción solo-ícono con `label` obligatorio (es el `aria-label` y el tooltip). `tone`:
`default` · `primary` · `danger`.

- **Usar** en acciones por fila (`RowActions`), cerrar paneles, topbar.
- **No usar** para la acción principal de una pantalla ni cuando el ícono no es obvio.

### Tooltip / StatusIcon

`Tooltip` muestra una etiqueta oscura en hover y foco, en portal (no lo recorta ninguna tabla).
Es decorativo: el control ya debe tener ese texto como nombre accesible. `StatusIcon` es un
ícono no interactivo que explica un estado (por ejemplo, el candado de una venta con cobros).

`InfoTooltip` es el `(i)` de ayuda junto a un título. Botón con `aria-label` igual al texto,
ícono `Info`, popover en portal al hover y al foco (también con Escape). El texto puede
envolver; no usa `whitespace-nowrap`. Sirve para la frase que antes iba debajo del título.

### Shell

- **Marca del sidebar:** ícono de ControlPyme y, al lado, el nombre de la empresa de la sesión.
  Si todavía no cargó, el fallback es `ControlPyme`. El pie del sidebar muestra el rol (o
  "Sin sesión") y no repite el nombre de la empresa.
- **Top bar:** `h1` con el título de la sección (`Inicio`, `Ventas`, y en Configuración el
  nombre activo, por ejemplo `Telegram` o `Cuentas y cajas`). La ayuda de esa pantalla, si
  existe, es un `InfoTooltip` al lado del título. No hay un segundo `PageHeader` debajo.
- **Configuración:** las secciones (Cuentas, Saldos, Clientes, Proveedores, Vendedores, Socios,
  Usuarios, Telegram, Auditoría) son ítems del grupo `CONFIGURACIÓN` y conservan `?seccion=`.
  El contenido ocupa el área principal, sin una barra de pestañas secundaria.

### Badge / CountPill

`Badge tone`: `success` · `warning` · `danger` · `info` · `neutral`, con punto (`dot`) por
defecto. Estados de registro: Cobrada (success), Pendiente (warning), Parcial (info),
Anulada (danger), Borrador (neutral).

- **No usar** Badge como botón ni para texto largo. `CountPill` para contadores en tabs y nav.

### Card · SectionCard · KpiCard

- `Card`: superficie blanca simple. Preferir `SectionCard` si el bloque tiene título.
- `SectionCard`: título + descripción + `actions` + cuerpo + `footer` opcional.
- `KpiCard`: micro-etiqueta con ícono tonal, cifra `text-figure`, detalle y `footer` (link).
  `tone`: `default` · `positive` · `pending` · `negative` · `accent`.
  `variant="hero"`: superficie tinta con halo violeta y cifra `text-figure-lg`.
  **Una sola** `hero` por pantalla (Disponible para retirar en Inicio).

### PageHeader · SectionHeader

El título de la pantalla es el `h1` de la top bar, no un `PageHeader` repetido. Las acciones
de la página van en `PageActions`, alineadas a la derecha, sin una segunda cabecera.
`SectionHeader`: `h2` de bloque. Si `description` es un string, se muestra como `InfoTooltip`
junto al título. La acción de crear va como `Button` con ícono `Plus`, nunca flotando.

### Tabs

Cambian **qué se mira** dentro de una pantalla (Confirmadas / Borradores / Cobros). Subrayado
violeta en la pestaña activa, `CountPill` opcional, flechas ←/→ entre pestañas.

- **No usar** Tabs para filtrar una lista: para eso, `ChoicePills` dentro de un `FilterBar`.

### Select

El **único** desplegable de la app. Reemplaza al `<select>` nativo en todos los casos.

API controlada:

```tsx
<Select
  label="Cuenta"                 // o aria-label / aria-labelledby / <label htmlFor={id}>
  placeholder="Elegí una cuenta"
  value={accountId}
  onChange={setAccountId}
  options={[{ value, label, description?, icon?, disabled? }]}
  searchable                     // true | false | "auto" (más de 8 opciones)
  name="financialAccountId"      // agrega <input type="hidden"> para formularios
  required disabled invalid hint size="sm|md" id
/>
```

- Trigger: borde cálido, fondo blanco, foco violeta, chevron que rota, placeholder en `ink-4`.
- Menú en **portal** (`document.body`), posición `fixed` calculada desde
  `getBoundingClientRect`, ancho mínimo = trigger, se invierte arriba si no entra abajo, se
  reposiciona en scroll/resize, `z-[60]` (por encima de Drawer `z-40` y diálogo `z-50`).
  Nunca se recorta dentro de un drawer o de un contenedor con `overflow`.
- Teclado: ↓ ↑ Inicio Fin RePág AvPág Enter Espacio Escape Tab y typeahead por letras.
  Escape cierra **solo** el menú (no el drawer) y devuelve el foco al trigger.
- Selección: checkmark violeta y texto en 600; opción activa con `bg-accent-tint`.
- Búsqueda inline (`searchable`) con normalización de acentos ("nunez" encuentra "Núñez").
  Activarla en clientes, proveedores, vendedores, ventas, gastos y comprobantes cuando la
  lista puede crecer (`searchable={lista.length > 5}`).
- ARIA: trigger `role="combobox"` con `aria-expanded`, `aria-controls`,
  `aria-haspopup="listbox"`, `aria-activedescendant`; lista `role="listbox"`; opciones
  `role="option"` con `aria-selected` y descripción vía `aria-describedby`.
- **No usar** para 2–5 opciones que conviene ver todas a la vez: `SegmentedControl`.

### SegmentedControl · ChoicePills

Radiogroup accesible para 2–5 opciones excluyentes. `SegmentedControl` es una pista única
(medio de cobro, tipo de factura, moneda, tipo de cuenta, período); `ChoicePills` son chips
separados que pueden envolver (filtros de estado). Flechas mueven **y** eligen; solo la
opción elegida entra en el orden de Tab. Admite ícono por opción y ninguna elegida
(`value=""`).

- **Usar** cuando las opciones son pocas, cortas y estables: Transferencia / Efectivo /
  Cheque / Canje con su ícono.
- **No usar** con más de 5 opciones o con etiquetas largas: `Select`.

### Campos: Field · TextInput · DateInput · MoneyInput · Checkbox · FileInput · Input

- Siempre con `label` visible arriba (htmlFor/id generado). Hint debajo, conectado por
  `aria-describedby`. Sin asteriscos: lo opcional se aclara en el label o el placeholder.
- `MoneyInput`: prefijo `$` / `US$` y código de moneda como decoración; `inputMode="decimal"`,
  `tabular-nums`. **El valor enviado es exactamente el texto tipeado** (lo parsea
  `parseArsToMinor`); el componente no reformatea.
- `DateInput`: fecha nativa con estilo del sistema y cifras tabulares.
- `Checkbox`: nativo restyleado (cuadro con check violeta).
- `FileInput`: zona de carga; el input real queda accesible por teclado.
- `Input`: input crudo para edición en línea dentro de una celda (requiere `aria-label`).

### Formularios: FormSection · FormGrid · FormFooter · Breakdown · Callout · FormMessage · CurrencyField

- `<form className="form"><fieldset><legend>Nombre del formulario</legend>…` — el `legend`
  nombra el grupo; dentro de un Drawer se oculta visualmente porque el header ya lo dice.
- `FormSection`: grupo con micro-título y línea ("Operación", "Fechas", "Importe",
  "Retenciones").
- `FormGrid`: pone campos cortos lado a lado cuando entran (fechas, moneda).
- `FormFooter`: resumen del efecto (`summary`), mensaje de resultado (`FormMessage`, tono
  inferido del texto) y acciones. Dentro de un Drawer queda **pegado abajo** con borde
  superior y agrega "Cancelar" (secundario) antes del primario.
- `Breakdown`: Neto + IVA = Total, la última fila es el total.
- `Callout`: explica el impacto ("Cancela $ X de la cuenta por cobrar. Entra en caja $ Y.").
- `CurrencyField`: ARS / USD como SegmentedControl; conserva un código distinto si ya venía.

### Drawer

Panel lateral (32 rem, `lg` 40 rem) para crear o editar sin perder la lista. Header con
título + subtítulo contextual (`description`) + IconButton "Cerrar"; cuerpo con scroll;
footer del formulario pegado abajo. Overlay cálido con blur, Escape y clic afuera cierran,
foco atrapado adentro y devuelto al cerrar, scroll del fondo bloqueado. Portal a `body`.

- **No usar** para lecturas largas ni para confirmar algo destructivo: `ConfirmDialog`.

### ConfirmDialog

Modal `role="alertdialog"` para acciones que no se deshacen desde la pantalla (descartar un
comprobante, eliminar un borrador, revocar una invitación, desactivar un usuario). El foco
arranca en **Cancelar**: Enter nunca destruye por accidente. Título como pregunta
("¿Revocar la invitación?"), descripción con la consecuencia y el nombre del registro,
botón `danger` con verbo + objeto ("Revocar invitación").

### Table · Th · Td · Truncate · CellStack

- Encabezado `sticky` en `surface-sunken` con micro-etiquetas; filas con hover cálido.
- `Td numeric` / `Th numeric`: alineado a la derecha, `tabular-nums`, sin corte de línea.
- Total por fila en 600; pendientes en `text-pending`; entradas `text-positive`, salidas
  `text-negative`.
- `compact` para tablas de 8+ columnas. `Truncate` corta a una línea con el texto completo
  en `title`. `CellStack`: línea principal + secundaria (nombre / email).
- Acciones por fila: última columna `Acciones`, `RowActions` con `IconButton`s.

### FilterBar · FilterSelect · FilterInput

Fila de filtros encima de la lista, todos de 36 px de alto, aplican al cambiar (sin botón
"Aplicar"). `trailing` para una nota o un conteo a la derecha.

### Notice · EmptyState · Toast

- `Notice`: estado de un bloque (cargando, error de lectura, sin permiso). Si el texto
  empieza con "Cargando" muestra spinner. Tonos: `neutral` · `info` · `warning` · `danger`.
- `EmptyState`: ícono + qué falta + cómo agregarlo (y acción opcional).
- Toast (`useToast`): confirma lo guardado, abajo a la derecha, 5 s, `aria-live="polite"`.

---

## 4. Patrones

### 4.1 Pantalla de lista

```
Top bar (h1 de la sección · InfoTooltip si hay ayuda · rol · Nuevo)
PageActions ([secundario] [primario + Plus])
Tabs (si hay vistas de la misma pantalla, no para cambiar de sección)
FilterBar (FilterSelect / FilterInput / ChoicePills)
Table | EmptyState | Notice
hint (regla de negocio en una línea, si hace falta)
```

### 4.2 Drawer de formulario

1. `Drawer title` = acción ("Registrar cobro"); `description` = qué hace en una frase.
2. `form.form > fieldset > legend` con el nombre del formulario (oculto en drawer).
3. `FormSection`s en orden de decisión: **qué** (operación / contraparte) → **cómo**
   (medio, cuenta) → **cuánto y cuándo** (importe, fechas, moneda) → extras (retenciones,
   nota).
4. `FormFooter summary={Breakdown | Callout}` + mensaje + `[Cancelar] [Primario]`.
5. Al guardar: cerrar el drawer, refrescar la lista y mostrar toast.

### 4.3 Tabla con acciones

Acciones como `IconButton` dentro de `RowActions` en la última columna (`w-28`, alineada a
la derecha). Orden: acción positiva (Cobrar, Confirmar, Acreditar) → editar → destructiva.
Si la acción no está disponible por una regla, mostrar `StatusIcon` con la razón en vez de
ocultar todo sin explicación.

### 4.4 Filtros

- Período: `FilterSelect` Año / Mes.
- Estado: `ChoicePills` ("Todos", "En cartera", "Depositados"…).
- Rango de fechas: `FilterInput type="date"` Desde / Hasta.
- Cuenta: `FilterSelect` con "Caja consolidada" como opción vacía.

### 4.5 Estados vacíos

Título en positivo y concreto ("Todavía no hay gastos."), detalle con el próximo paso
("Cargá la primera factura con “Nuevo gasto”."). Nunca una tabla vacía con encabezados solos.

### 4.6 Confirmaciones destructivas

Clic en la acción (`IconButton tone="danger"` o `Button variant="danger-ghost"`) → abre
`ConfirmDialog` → confirmar ejecuta. La anulación de una venta usa su propio Drawer porque
pide un motivo; ahí el botón final es `danger` y el panel muestra un aviso terracota con la
consecuencia.

### 4.7 Dashboard (Inicio)

Fecha en micro-etiqueta + `InfoTooltip` con el rango, y selector de **Año / Mes** con `FilterSelect`
(default: mes actual en Argentina; meses futuros deshabilitados). Fila héroe: **Disponible para
retirar** (KpiCard hero, `InfoTooltip` con la fórmula) + 4 KPIs (Rentabilidad neta, Caja líquida,
Por cobrar, Cheques por cobrar aparte). Debajo: "Rentabilidad del mes" (ventas facturadas /
pendientes / sin factura − fijos − variables − comisiones, con la lista de gastos fijos sin cargar) y
"Disponible para retiros" (caja líquida − deuda con socios − fijos pendientes − IVA a pagar −
comisiones pendientes). Luego "Para hacer" y "Caja por cuenta"; al final Movimiento del mes y Retiros
de socios. Solo datos que la API ya devuelve.

---

## 5. Accesibilidad

- Contraste AA en todo texto legible (ver tablas de color). `ink-4` solo para no-texto.
- Foco visible siempre: `shadow-focus` (anillo violeta de 3 px) en controles; `outline`
  violeta global como red de seguridad.
- Todo control tiene nombre accesible: label visible, `aria-label` o `aria-labelledby`.
  Los `IconButton` exigen `label`.
- Select: patrón _select-only combobox_ de WAI-ARIA (ver §3). SegmentedControl: patrón
  _radio group_ con tabindex itinerante. Tabs: patrón _tabs_ con flechas.
- Drawer y ConfirmDialog: `role="dialog"` / `alertdialog`, `aria-modal`, nombre por título,
  foco atrapado y devuelto, Escape cierra solo la capa superior.
- Íconos decorativos con `aria-hidden`. Las micro-etiquetas se escriben en minúscula y se
  transforman por CSS.
- `prefers-reduced-motion` respetado globalmente.
- Mensajes de resultado con `role="status"`; toasts en región `aria-live`.

---

## 6. Reglas duras

1. **Cero `<select>` nativos** en `apps/web/src`. Se verifica con
   `grep -rn "<select" apps/web/src` → 0.
2. **Cero `window.confirm`, `window.alert`, `prompt`.** Destructivo → `ConfirmDialog`.
3. **Montos siempre `tabular-nums` y alineados a la derecha** en tablas (`Td numeric`),
   sin cortar `$` de la cifra.
4. **Fechas `dd/mm/aaaa`** con `formatDay`, tabulares.
5. **Sin hex en componentes.** Colores, radios, sombras y tipografía salen de tokens.
6. **Un solo `primary` por vista/formulario.** El violeta no decora.
7. **La semántica de color no se reinterpreta**: verde nunca es "pendiente", rojo nunca es
   "nuevo".
8. **Todo formulario dice qué va a pasar** antes de guardar cuando hay impacto en caja,
   IVA o cuenta por cobrar/pagar.
9. **Los componentes de UI no cambian datos**: no reformatean montos ni alteran payloads;
   la lógica de negocio vive en la pantalla.
10. **Copy en voseo rioplatense**, frases cortas, verbo + objeto en botones ("Guardar
    cobro", "Revocar invitación").

---

## 7. Checklist de PR (UI)

- [ ] `grep -rn "<select" apps/web/src` devuelve 0.
- [ ] Sin hex nuevos fuera de `app.css`.
- [ ] Montos con `Td numeric` / `amount` / `tabular-nums`.
- [ ] Acciones destructivas pasan por `ConfirmDialog`.
- [ ] Drawers con `description` y `FormFooter`.
- [ ] Todos los controles con label o `aria-label`; IconButtons con `label`.
- [ ] Estados de carga, error y vacío cubiertos.
- [ ] Tests interactúan por rol (`combobox` → `option`, `radio`), no por `fireEvent.change`
      sobre selects.

---

## 8. Mapa de archivos

| Archivo (`apps/web/src/components/ui/`) | Contenido                                                                                                                        |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `index.tsx`                             | Reexporta todo el kit                                                                                                            |
| `Button.tsx`                            | Button, IconButton, RowActions, StatusIcon                                                                                       |
| `Badge.tsx`                             | Badge, CountPill                                                                                                                 |
| `Card.tsx`                              | Card, SectionCard, KpiCard                                                                                                       |
| `PageHeader.tsx`                        | PageHeader, PageActions, SectionHeader                                                                                           |
| `Tabs.tsx`                              | Tabs                                                                                                                             |
| `Select.tsx`                            | Select (combobox con portal, teclado y búsqueda)                                                                                 |
| `SegmentedControl.tsx`                  | SegmentedControl, ChoicePills                                                                                                    |
| `Field.tsx`                             | Field, TextInput, DateInput, MoneyInput, Input, Checkbox, FileInput, FormSection, FormGrid, FormFooter, Breakdown, CurrencyField |
| `FilterBar.tsx`                         | FilterBar, FilterSelect, FilterInput                                                                                             |
| `Drawer.tsx`                            | Drawer, useDrawer                                                                                                                |
| `ConfirmDialog.tsx`                     | ConfirmDialog                                                                                                                    |
| `Table.tsx`                             | Table, Th, Td, Truncate, CellStack                                                                                               |
| `Feedback.tsx`                          | Notice, EmptyState, FormMessage, Callout                                                                                         |
| `Tooltip.tsx`                           | Tooltip                                                                                                                          |
| `InfoTooltip.tsx`                       | InfoTooltip                                                                                                                      |
| `toast.tsx`                             | ToastProvider, useToast                                                                                                          |
| `internal.ts`                           | cx, normalize, capas de Escape, scroll lock, foco                                                                                |
| `apps/web/src/testing/ui.ts`            | Helpers de test: `chooseOption`, `optionNames`                                                                                   |
