import { Pencil, Plus, Power, PowerOff } from "lucide-react";
import { useState } from "react";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogParty, LoadResult } from "../catalog/types.js";
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  FilterBar,
  FilterSelect,
  FormFooter,
  FormSection,
  IconButton,
  InfoTooltip,
  MoneyInput,
  Notice,
  RowActions,
  Select,
  Table,
  Td,
  TextInput,
  Th,
  Truncate,
} from "../components/ui/index.js";
import { formatArsMinor } from "../money/format-ars.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import type { ExpenseCommandResult } from "./load.js";
import { EXPENSE_CATEGORIES } from "./categories.js";
import type {
  MonthlyRecurring,
  MonthlyRecurringRow,
  RecurringTemplate,
  RecurringTemplateInput,
} from "./types.js";

const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/**
 * The monthly checklist of fixed costs. A template is loaded when an expense of the month
 * names it; a missing one opens the expense form already set to that template.
 */
export function FixedExpensesPanel({
  monthly,
  templates,
  year,
  month,
  canWrite,
  onYear,
  onMonth,
  onLoadExpense,
  onNewTemplate,
  onEditTemplate,
  onToggleTemplate,
}: {
  monthly: LoadResult<MonthlyRecurring> | undefined;
  templates: LoadResult<RecurringTemplate[]> | undefined;
  year: string;
  month: string;
  canWrite: boolean;
  onYear: (year: string) => void;
  onMonth: (month: string) => void;
  onLoadExpense: (row: MonthlyRecurringRow) => void;
  onNewTemplate: () => void;
  onEditTemplate: (template: RecurringTemplate) => void;
  onToggleTemplate: (template: RecurringTemplate) => void;
}) {
  const current = Number(new Date().toISOString().slice(0, 4));
  const years = [current - 1, current, current + 1];
  return (
    <div className="grid gap-5">
      <FilterBar
        trailing={
          canWrite ? (
            <Button variant="secondary" icon={Plus} onClick={onNewTemplate}>
              Nueva plantilla
            </Button>
          ) : undefined
        }
      >
        <FilterSelect
          label="Año"
          value={year}
          className="w-28"
          onChange={onYear}
          options={years.map((item) => ({ value: String(item), label: String(item) }))}
        />
        <FilterSelect
          label="Mes"
          value={month}
          className="w-40"
          searchable={false}
          onChange={onMonth}
          options={MONTHS.map((label, index) => ({ value: String(index + 1), label }))}
        />
      </FilterBar>
      <section className="grid gap-3">
        <h3 className="text-body font-semibold text-ink">Gastos fijos · {monthLabel(month)}</h3>
        <MonthlyTable
          monthly={monthly}
          canWrite={canWrite}
          onLoadExpense={onLoadExpense}
          onEditTemplate={onEditTemplate}
        />
      </section>
      <section className="grid gap-3">
        <h3 className="text-body font-semibold text-ink">Plantillas</h3>
        <TemplatesTable
          templates={templates}
          canWrite={canWrite}
          onEditTemplate={onEditTemplate}
          onToggleTemplate={onToggleTemplate}
        />
      </section>
    </div>
  );
}

function MonthlyTable({
  monthly,
  canWrite,
  onLoadExpense,
  onEditTemplate,
}: {
  monthly: LoadResult<MonthlyRecurring> | undefined;
  canWrite: boolean;
  onLoadExpense: (row: MonthlyRecurringRow) => void;
  onEditTemplate: (template: RecurringTemplate) => void;
}) {
  if (monthly === undefined) {
    return <Notice>Cargando gastos fijos…</Notice>;
  }
  if (monthly.status !== "ok") {
    return <Notice>{loadMessage(monthly)}</Notice>;
  }
  if (monthly.data.rows.length === 0) {
    return (
      <EmptyState
        icon={Plus}
        title="No hay gastos fijos activos."
        detail="Creá una plantilla con su importe esperado y aparece acá cada mes."
      />
    );
  }
  return (
    <Table label="Gastos fijos del mes" compact>
      <thead>
        <tr>
          <Th>Gasto fijo</Th>
          <Th>Proveedor</Th>
          <Th numeric>Esperado</Th>
          <Th numeric>Cargado</Th>
          <Th>Estado</Th>
          {canWrite ? <Th className="w-28 min-w-28 !text-right">Acciones</Th> : null}
        </tr>
      </thead>
      <tbody>
        {monthly.data.rows.map((row) => (
          <tr key={row.templateId}>
            <Td>
              <Truncate text={row.name} className="max-w-40" />
              {row.category === null ? null : (
                <span className="block text-caption text-ink-3">{row.category}</span>
              )}
            </Td>
            <Td>
              <Truncate
                text={row.defaultSupplierName ?? "Sin proveedor fijo"}
                className="max-w-32"
              />
            </Td>
            <Td numeric>
              {row.expectedAmountMinor === null ? "—" : formatArsMinor(row.expectedAmountMinor)}
            </Td>
            <Td numeric className={row.status === "loaded" ? "font-semibold" : "text-ink-3"}>
              {row.status === "loaded" ? formatArsMinor(row.loadedAmountMinor) : "—"}
            </Td>
            <Td>
              {row.status === "loaded" ? (
                <Badge tone="success">Cargado</Badge>
              ) : (
                <Badge tone="warning">Falta cargar</Badge>
              )}
            </Td>
            {canWrite ? (
              <Td>
                <RowActions>
                  {row.status === "missing" ? (
                    <IconButton
                      label="Cargar gasto"
                      icon={Plus}
                      tone="primary"
                      onClick={() => onLoadExpense(row)}
                    />
                  ) : null}
                  <IconButton
                    label="Editar plantilla"
                    icon={Pencil}
                    onClick={() => onEditTemplate(row)}
                  />
                </RowActions>
              </Td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function TemplatesTable({
  templates,
  canWrite,
  onEditTemplate,
  onToggleTemplate,
}: {
  templates: LoadResult<RecurringTemplate[]> | undefined;
  canWrite: boolean;
  onEditTemplate: (template: RecurringTemplate) => void;
  onToggleTemplate: (template: RecurringTemplate) => void;
}) {
  if (templates === undefined) {
    return <Notice>Cargando plantillas…</Notice>;
  }
  if (templates.status !== "ok") {
    return <Notice>{loadMessage(templates)}</Notice>;
  }
  if (templates.data.length === 0) {
    return <Notice>Todavía no hay plantillas de gasto fijo.</Notice>;
  }
  return (
    <Table label="Plantillas de gasto fijo" compact>
      <thead>
        <tr>
          <Th>Nombre</Th>
          <Th>Categoría</Th>
          <Th>Proveedor</Th>
          <Th numeric>Esperado</Th>
          <Th>Estado</Th>
          {canWrite ? <Th className="w-28 min-w-28 !text-right">Acciones</Th> : null}
        </tr>
      </thead>
      <tbody>
        {templates.data.map((template) => (
          <tr key={template.templateId}>
            <Td>
              <Truncate text={template.name} className="max-w-40" />
            </Td>
            <Td>{template.category ?? "Sin categoría"}</Td>
            <Td>
              <Truncate
                text={template.defaultSupplierName ?? "Sin proveedor fijo"}
                className="max-w-32"
              />
            </Td>
            <Td numeric>
              {template.expectedAmountMinor === null
                ? "—"
                : formatArsMinor(template.expectedAmountMinor)}
            </Td>
            <Td>
              <Badge tone={template.active ? "success" : "neutral"}>
                {template.active ? "Activa" : "Inactiva"}
              </Badge>
            </Td>
            {canWrite ? (
              <Td>
                <RowActions>
                  <IconButton
                    label="Editar plantilla"
                    icon={Pencil}
                    onClick={() => onEditTemplate(template)}
                  />
                  <IconButton
                    label={template.active ? "Desactivar" : "Activar"}
                    icon={template.active ? PowerOff : Power}
                    tone={template.active ? "danger" : "default"}
                    onClick={() => onToggleTemplate(template)}
                  />
                </RowActions>
              </Td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

const TEMPLATE_HELP =
  "Una plantilla es lo que esperás pagar cada mes. No es una deuda: se cuenta en el mes cuando cargás el gasto real y lo vinculás a la plantilla.";

/** Creates or edits a template. An omitted supplier or amount is cleared on save. */
export function RecurringTemplateForm({
  template,
  suppliers,
  submit,
  onSaved,
}: {
  template?: RecurringTemplate;
  suppliers: CatalogParty[];
  submit: (
    input: RecurringTemplateInput,
    mode: "create" | "update",
  ) => Promise<ExpenseCommandResult>;
  onSaved: (message: string) => void;
}) {
  const editing = template !== undefined;
  const [name, setName] = useState(template?.name ?? "");
  const [category, setCategory] = useState(template?.category ?? "");
  const [supplierPartyId, setSupplierPartyId] = useState(template?.defaultSupplierPartyId ?? "");
  const [expected, setExpected] = useState(
    template?.expectedAmountMinor === null || template?.expectedAmountMinor === undefined
      ? ""
      : minorField(template.expectedAmountMinor),
  );
  const [active, setActive] = useState(template?.active ?? true);
  const [templateId] = useState(() => template?.templateId ?? crypto.randomUUID());
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const currentSignature = [name, category, supplierPartyId, expected, active].join("\n");
  if (currentSignature !== signature) {
    setSignature(currentSignature);
    setIdempotencyKey(crypto.randomUUID());
  }
  const categories = [
    ...new Set([...EXPENSE_CATEGORIES, ...(template?.category ? [template.category] : [])]),
  ];

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const expectedAmountMinor = expected.trim() === "" ? undefined : parseArsToMinor(expected);
        if (
          pending ||
          name.trim() === "" ||
          (expected.trim() !== "" && expectedAmountMinor === undefined)
        ) {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit(
          {
            templateId,
            idempotencyKey,
            name: name.trim(),
            ...(category === "" ? {} : { category }),
            ...(supplierPartyId === "" ? {} : { defaultSupplierPartyId: supplierPartyId }),
            ...(expectedAmountMinor === undefined ? {} : { expectedAmountMinor }),
            active,
          },
          editing ? "update" : "create",
        ).then((result) => {
          setPending(false);
          if (result.outcome === "ok") {
            onSaved(editing ? "Plantilla actualizada." : "Plantilla creada.");
            return;
          }
          setMessage(result.message ?? outcomeMessage(result.outcome));
        });
      }}
    >
      <fieldset>
        <legend>{editing ? "Editar plantilla" : "Nueva plantilla"}</legend>
        <FormSection
          title="Gasto fijo"
          description={
            <span className="inline-flex items-center gap-1.5">
              {TEMPLATE_HELP}
              <InfoTooltip text={TEMPLATE_HELP} />
            </span>
          }
        >
          <TextInput
            label="Nombre"
            value={name}
            placeholder="Alquiler oficina"
            onChange={(event) => setName(event.target.value)}
          />
          <Select
            label="Categoría"
            value={category}
            options={[
              { value: "", label: "Sin categoría" },
              ...categories.map((item) => ({ value: item, label: item })),
            ]}
            onChange={setCategory}
          />
          <Select
            label="Proveedor habitual"
            placeholder="Sin proveedor fijo"
            value={supplierPartyId}
            searchable={suppliers.length > 5}
            searchPlaceholder="Buscar proveedor…"
            emptyMessage="No hay proveedores activos."
            options={[
              { value: "", label: "Sin proveedor fijo" },
              ...suppliers.map((party) => ({ value: party.partyId, label: party.displayName })),
            ]}
            onChange={setSupplierPartyId}
          />
        </FormSection>
        <FormSection title="Previsión">
          <MoneyInput
            label="Importe esperado"
            currency="ARS"
            value={expected}
            placeholder="0,00"
            hint="Opcional. Es lo que esperás pagar; el gasto real puede ser otro."
            onChange={(event) => setExpected(event.target.value)}
          />
          <Checkbox
            label="Plantilla activa"
            checked={active}
            hint="Las inactivas no aparecen en el mes, pero conservan los gastos ya cargados."
            onChange={(event) => setActive(event.target.checked)}
          />
        </FormSection>
        <FormFooter message={message}>
          <Button type="submit" pending={pending}>
            Guardar plantilla
          </Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}

function outcomeMessage(outcome: ExpenseCommandResult["outcome"]): string {
  if (outcome === "invalid") {
    return "Revisá los datos.";
  }
  if (outcome === "conflict") {
    return "Esa clave ya se usó con otros datos.";
  }
  if (outcome === "forbidden") {
    return "No tenés permiso para cargar esto.";
  }
  return "No pudimos guardar.";
}

function minorField(minor: string): string {
  return formatArsMinor(minor).replace("$ ", "");
}

export function monthLabel(month: string): string {
  return MONTHS[Number(month) - 1] ?? "el mes";
}
