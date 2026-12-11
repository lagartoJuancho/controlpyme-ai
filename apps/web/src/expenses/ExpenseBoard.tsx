import { FileText, Plus, Receipt, UserRound, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Badge,
  Breakdown,
  Button,
  CurrencyField,
  DateInput,
  Drawer,
  EmptyState,
  FormFooter,
  FormGrid,
  FormSection,
  MoneyInput,
  Notice,
  PageActions,
  SegmentedControl,
  Select,
  Table,
  Tabs,
  FilterBar,
  FilterSelect,
  InfoTooltip,
  Td,
  TextInput,
  Th,
  Truncate,
} from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogAccount, CatalogParty, LoadResult } from "../catalog/types.js";
import { formatDay } from "../dashboard/range.js";
import { formatArsMinor } from "../money/format-ars.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import { EXPENSE_CATEGORIES } from "./categories.js";
import { FixedExpensesPanel, RecurringTemplateForm } from "./FixedExpenses.js";
import {
  confirmExpense,
  loadExpenseAccounts,
  loadExpensePayments,
  loadExpenses,
  loadExpenseSession,
  loadMonthlyRecurring,
  loadRecurringTemplates,
  saveRecurringTemplate,
  type ExpenseCommandResult,
  type ListedExpensePayment,
  loadExpensePartners,
  loadExpenseSuppliers,
  recordPayment,
  type ExpenseOutcome,
} from "./load.js";
import type {
  CostType,
  ExpenseInput,
  ExpenseRow,
  ExpenseSession,
  MonthlyRecurring,
  MonthlyRecurringRow,
  PaymentInput,
  RecurringTemplate,
  RecurringTemplateInput,
} from "./types.js";

const STATE_LABEL = {
  pending: "Pendiente",
  partial: "Parcial",
  paid: "Pagada",
  paid_by_partner: "Pagado por socio",
} as const;

const STATE_TONE = {
  pending: "warning",
  partial: "info",
  paid: "success",
  paid_by_partner: "info",
} as const;

const PARTNER_PAID_HELP =
  "Si un socio pagó la factura con su plata, el gasto cuenta en el mes pero no sale de la caja. La empresa le debe ese importe al socio hasta que se lo reembolse desde Socios.";

const COST_TYPE_LABEL = { fixed: "Fijo", variable: "Variable" } as const;
const COST_FILTER_OPTIONS = [
  { value: "all", label: "Todos los costos" },
  { value: "fixed", label: "Fijos" },
  { value: "variable", label: "Variables" },
];

/** The preset the monthly checklist sends to the expense form. */
type ExpensePreset = {
  key: string;
  templateId: string;
  supplierPartyId: string;
  description: string;
  category: string;
};

interface ExpenseBoardProps {
  loadExpenses?: () => Promise<LoadResult<ExpenseRow[]>>;
  loadSuppliers?: () => Promise<LoadResult<CatalogParty[]>>;
  loadPartners?: () => Promise<LoadResult<CatalogParty[]>>;
  loadAccounts?: () => Promise<LoadResult<CatalogAccount[]>>;
  loadTemplates?: () => Promise<LoadResult<RecurringTemplate[]>>;
  loadMonthly?: (year: string, month: string) => Promise<LoadResult<MonthlyRecurring>>;
  session?: () => Promise<ExpenseSession>;
  confirmExpense?: typeof confirmExpense;
  recordPayment?: typeof recordPayment;
  saveTemplate?: typeof saveRecurringTemplate;
  layout?: "inline" | "drawers";
  initialTab?: string | null;
  initialDrawer?: string | null;
}

export function ExpenseBoard({
  loadExpenses: readExpenses = loadExpenses,
  loadSuppliers: readSuppliers = loadExpenseSuppliers,
  loadPartners: readPartners = loadExpensePartners,
  loadAccounts: readAccounts = loadExpenseAccounts,
  loadTemplates: readTemplates = loadRecurringTemplates,
  loadMonthly: readMonthly = loadMonthlyRecurring,
  session = loadExpenseSession,
  confirmExpense: saveExpense = confirmExpense,
  recordPayment: savePayment = recordPayment,
  saveTemplate: writeTemplate = saveRecurringTemplate,
  layout = "inline",
  initialTab = null,
  initialDrawer = null,
}: ExpenseBoardProps) {
  const [expenses, setExpenses] = useState<LoadResult<ExpenseRow[]> | undefined>();
  const [suppliers, setSuppliers] = useState<LoadResult<CatalogParty[]> | undefined>();
  const [partners, setPartners] = useState<LoadResult<CatalogParty[]> | undefined>();
  const [accounts, setAccounts] = useState<LoadResult<CatalogAccount[]> | undefined>();
  const [templates, setTemplates] = useState<LoadResult<RecurringTemplate[]> | undefined>();
  const [monthly, setMonthly] = useState<LoadResult<MonthlyRecurring> | undefined>();
  const [write, setWrite] = useState<ExpenseSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState(
    initialTab === "pagos" || initialTab === "fijos" ? initialTab : "gastos",
  );
  const [drawer, setDrawer] = useState<"gasto" | "pago" | "plantilla" | null>(
    initialDrawer === "gasto" || initialDrawer === "pago" ? initialDrawer : null,
  );
  const [costFilter, setCostFilter] = useState("all");
  const current = today();
  const [year, setYear] = useState(current.slice(0, 4));
  const [month, setMonth] = useState(String(Number(current.slice(5, 7))));
  const [preset, setPreset] = useState<ExpensePreset | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<RecurringTemplate | null>(null);
  const toast = useToast();

  useEffect(() => {
    let active = true;
    void Promise.all([
      readExpenses(),
      readSuppliers(),
      readAccounts(),
      readTemplates(),
      readPartners(),
    ]).then(([nextExpenses, nextSuppliers, nextAccounts, nextTemplates, nextPartners]) => {
      if (!active) {
        return;
      }
      setExpenses(nextExpenses);
      setSuppliers(nextSuppliers);
      setAccounts(nextAccounts);
      setTemplates(nextTemplates);
      setPartners(nextPartners);
    });
    return () => {
      active = false;
    };
  }, [readExpenses, readSuppliers, readAccounts, readTemplates, readPartners, version]);

  useEffect(() => {
    let active = true;
    void readMonthly(year, month).then((next) => {
      if (active) {
        setMonthly(next);
      }
    });
    return () => {
      active = false;
    };
  }, [readMonthly, year, month, version]);

  useEffect(() => {
    let active = true;
    void session().then((next) => {
      if (active) {
        setWrite(next);
      }
    });
    return () => {
      active = false;
    };
  }, [session]);

  const ready = write.status === "ready" ? write : undefined;
  const canWrite = ready?.role === "ADMIN" || ready?.role === "OPERATOR";
  const supplierRows = suppliers?.status === "ok" ? suppliers.data : [];
  const openExpenses =
    expenses?.status === "ok"
      ? expenses.data.filter((expense) => openMinor(expense.payableOpenAmountMinor))
      : [];
  const usedCategories =
    expenses?.status === "ok"
      ? expenses.data.flatMap((expense) => (expense.category === null ? [] : [expense.category]))
      : [];
  const activeTemplates =
    templates?.status === "ok" ? templates.data.filter((template) => template.active) : [];
  const visibleExpenses: LoadResult<ExpenseRow[]> | undefined =
    expenses?.status === "ok"
      ? {
          status: "ok",
          data: expenses.data.filter(
            (expense) => costFilter === "all" || expense.costType === costFilter,
          ),
        }
      : expenses;
  const moneyAccounts =
    accounts?.status === "ok"
      ? accounts.data.filter(
          (account) =>
            account.status === "active" &&
            account.movesCash &&
            (account.kind === "bank" || account.kind === "cash"),
        )
      : [];

  const reload = () => setVersion((current) => current + 1);
  const savedInDrawer = (message: string) => {
    reload();
    setDrawer(null);
    toast(message);
  };
  const templateForm = (onSaved: (message: string) => void) =>
    canWrite && suppliers?.status === "ok" ? (
      <RecurringTemplateForm
        key={editingTemplate?.templateId ?? "nueva-plantilla"}
        {...(editingTemplate === null ? {} : { template: editingTemplate })}
        suppliers={suppliers.data.filter((party) => party.status === "active")}
        submit={(input, mode) => writeTemplate(ready?.csrfToken ?? "", input, mode)}
        onSaved={onSaved}
      />
    ) : null;
  const toggleTemplate = (template: RecurringTemplate) => {
    if (ready === undefined) {
      return;
    }
    void writeTemplate(
      ready.csrfToken,
      {
        templateId: template.templateId,
        idempotencyKey: crypto.randomUUID(),
        name: template.name,
        ...(template.category === null ? {} : { category: template.category }),
        ...(template.defaultSupplierPartyId === null
          ? {}
          : { defaultSupplierPartyId: template.defaultSupplierPartyId }),
        ...(template.expectedAmountMinor === null
          ? {}
          : { expectedAmountMinor: template.expectedAmountMinor }),
        active: !template.active,
      },
      "update",
    ).then((result) => {
      if (result.outcome === "ok") {
        reload();
        toast(template.active ? "Plantilla desactivada." : "Plantilla activada.");
      } else {
        toast(result.message ?? "No pudimos guardar.");
      }
    });
  };

  const expenseForm = (onSaved: (message: string) => void) =>
    canWrite && ready !== undefined && suppliers?.status === "ok" ? (
      <ExpenseForm
        key={preset?.key ?? "nuevo"}
        suppliers={suppliers.data.filter((party) => party.status === "active")}
        partners={
          partners?.status === "ok"
            ? partners.data.filter((party) => party.status === "active")
            : []
        }
        categories={[...new Set([...EXPENSE_CATEGORIES, ...usedCategories])]}
        templates={activeTemplates}
        {...(preset === null ? {} : { preset })}
        submit={(input) => saveExpense(ready.csrfToken, input)}
        onSaved={onSaved}
      />
    ) : null;
  const loadFromChecklist = (row: MonthlyRecurringRow) => {
    setPreset({
      key: `${row.templateId}-${Date.now()}`,
      templateId: row.templateId,
      supplierPartyId: row.defaultSupplierPartyId ?? "",
      description: row.name,
      category: row.category ?? "",
    });
    setDrawer("gasto");
  };
  const payForm = (onSaved: (message: string) => void) =>
    canWrite && ready !== undefined ? (
      <PayForm
        expenses={openExpenses}
        accounts={moneyAccounts}
        suppliers={supplierRows}
        submit={(input) => savePayment(ready.csrfToken, input)}
        onSaved={onSaved}
      />
    ) : null;

  if (layout === "drawers") {
    return (
      <div>
        {canWrite ? (
          <PageActions>
            <Button variant="secondary" icon={Wallet} onClick={() => setDrawer("pago")}>
              Registrar pago
            </Button>
            <Button
              icon={Plus}
              onClick={() => {
                setPreset(null);
                setDrawer("gasto");
              }}
            >
              Nuevo gasto
            </Button>
          </PageActions>
        ) : null}
        <Tabs
          label="Gastos"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "gastos", label: "Gastos" },
            { id: "fijos", label: "Fijos del mes" },
            { id: "pagos", label: "Pagos" },
          ]}
        />
        <div className="mt-5">
          {tab === "gastos" ? (
            <div className="grid gap-4">
              <FilterBar>
                <FilterSelect
                  label="Tipo de costo"
                  value={costFilter}
                  className="w-48"
                  searchable={false}
                  onChange={setCostFilter}
                  options={COST_FILTER_OPTIONS}
                />
              </FilterBar>
              <ExpenseTable expenses={visibleExpenses} suppliers={supplierRows} />
            </div>
          ) : null}
          {tab === "fijos" ? (
            <FixedExpensesPanel
              monthly={monthly}
              templates={templates}
              year={year}
              month={month}
              canWrite={canWrite}
              onYear={setYear}
              onMonth={setMonth}
              onLoadExpense={loadFromChecklist}
              onNewTemplate={() => {
                setEditingTemplate(null);
                setDrawer("plantilla");
              }}
              onEditTemplate={(template) => {
                setEditingTemplate(template);
                setDrawer("plantilla");
              }}
              onToggleTemplate={toggleTemplate}
            />
          ) : null}
          {tab === "pagos" ? <PaidTable expenses={expenses} suppliers={supplierRows} /> : null}
        </div>
        <Drawer
          open={drawer === "gasto"}
          title="Nuevo gasto"
          description="La factura A deja el IVA como crédito fiscal. La C toma el total como gasto."
          onClose={() => setDrawer(null)}
        >
          {expenseForm(savedInDrawer)}
        </Drawer>
        <Drawer
          open={drawer === "plantilla"}
          title={editingTemplate === null ? "Nueva plantilla" : "Editar plantilla"}
          description="Una plantilla es un gasto fijo que se repite cada mes."
          onClose={() => setDrawer(null)}
        >
          {templateForm((message) => {
            setEditingTemplate(null);
            savedInDrawer(message);
          })}
        </Drawer>
        <Drawer
          open={drawer === "pago"}
          title="Registrar pago"
          description="El pago sale de un banco o del efectivo. El canje no es un pago."
          onClose={() => setDrawer(null)}
        >
          {payForm(savedInDrawer)}
        </Drawer>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {expenseForm(reload)}
      {payForm(reload)}
      <ExpenseTable expenses={visibleExpenses} suppliers={supplierRows} />
      <p className="hint">
        La factura A deja el IVA ingresado como crédito fiscal. La factura C toma el total como
        gasto, sin IVA computable. El pago sale de un banco o del efectivo. El canje no es un pago.
      </p>
    </div>
  );
}

function ExpenseForm({
  suppliers,
  partners,
  categories,
  templates,
  preset,
  submit,
  onSaved,
}: {
  suppliers: CatalogParty[];
  partners: CatalogParty[];
  categories: string[];
  templates: RecurringTemplate[];
  preset?: ExpensePreset;
  submit: (input: ExpenseInput) => Promise<ExpenseCommandResult>;
  onSaved: (message: string) => void;
}) {
  const [supplierPartyId, setSupplierPartyId] = useState(preset?.supplierPartyId ?? "");
  const [description, setDescription] = useState(preset?.description ?? "");
  const [category, setCategory] = useState(preset?.category ?? "");
  const [costType, setCostType] = useState<CostType>(preset === undefined ? "variable" : "fixed");
  const [templateId, setTemplateId] = useState(preset?.templateId ?? "");
  const [expenseDate, setExpenseDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [expectedPaymentDate, setExpectedPaymentDate] = useState(today);
  const [currency, setCurrency] = useState("ARS");
  const [invoiceKind, setInvoiceKind] = useState<"A" | "C">("A");
  const [net, setNet] = useState("");
  const [vat, setVat] = useState("");
  const [total, setTotal] = useState("");
  const [paidBy, setPaidBy] = useState<"company" | "partner">("company");
  const [payerPartnerId, setPayerPartnerId] = useState("");
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const currentSignature = [
    paidBy,
    payerPartnerId,
    supplierPartyId,
    description,
    category,
    costType,
    templateId,
    expenseDate,
    dueDate,
    expectedPaymentDate,
    currency,
    invoiceKind,
    net,
    vat,
    total,
  ].join("\n");
  if (currentSignature !== signature) {
    setSignature(currentSignature);
    setCommand(newCommand());
  }
  const netPreview = parseArsToMinor(net);
  const vatPreview = vat.trim() === "" ? "0" : parseArsToMinor(vat, { allowZero: true });

  /** Choosing a template fills the supplier, description and category when they are empty. */
  const chooseTemplate = (id: string) => {
    setTemplateId(id);
    const template = templates.find((item) => item.templateId === id);
    if (template === undefined) {
      return;
    }
    setCostType("fixed");
    if (supplierPartyId === "" && template.defaultSupplierPartyId !== null) {
      setSupplierPartyId(template.defaultSupplierPartyId);
    }
    if (description.trim() === "") {
      setDescription(template.name);
    }
    if (category === "" && template.category !== null) {
      setCategory(template.category);
    }
  };

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const netAmountMinor = parseArsToMinor(net);
        const vatAmountMinor = parseArsToMinor(vat, { allowZero: true });
        const totalAmountMinor = parseArsToMinor(total);
        const amounts =
          invoiceKind === "A"
            ? netAmountMinor !== undefined && vatAmountMinor !== undefined
            : totalAmountMinor !== undefined;
        const byPartner = paidBy === "partner";
        if (pending || supplierPartyId === "" || description.trim() === "" || !amounts) {
          setMessage("Revisá los datos.");
          return;
        }
        if (byPartner && payerPartnerId === "") {
          setMessage("Elegí el socio que pagó.");
          return;
        }
        if (byPartner && currency.trim().toUpperCase() !== "ARS") {
          setMessage("Un gasto pagado por un socio se carga en ARS.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          expenseId: command.id,
          idempotencyKey: command.idempotencyKey,
          supplierPartyId,
          description: description.trim(),
          ...(category.trim() === "" ? {} : { category: category.trim() }),
          expenseDate,
          dueDate,
          expectedPaymentDate,
          currency: currency.trim().toUpperCase(),
          invoiceKind,
          ...(invoiceKind === "A" ? { netAmountMinor, vatAmountMinor } : { totalAmountMinor }),
          costType,
          ...(templateId === "" || costType !== "fixed" ? {} : { recurringTemplateId: templateId }),
          ...(byPartner ? { paidByPartnerPartyId: payerPartnerId } : {}),
        }).then((result) => {
          setPending(false);
          if (result.outcome === "ok") {
            setSupplierPartyId("");
            setDescription("");
            setCategory("");
            setCostType("variable");
            setTemplateId("");
            setNet("");
            setVat("");
            setTotal("");
            setPaidBy("company");
            setPayerPartnerId("");
            setMessage("Gasto cargado. Si lo reenviás igual, no se duplica.");
            onSaved("Gasto cargado.");
            return;
          }
          setMessage(result.message ?? outcomeMessage(result.outcome));
        });
      }}
    >
      <fieldset>
        <legend>Cargar gasto</legend>
        <FormSection title="Operación">
          <Select
            label="Proveedor"
            placeholder="Elegí un proveedor"
            value={supplierPartyId}
            searchable={suppliers.length > 5}
            searchPlaceholder="Buscar proveedor…"
            emptyMessage="No hay proveedores activos."
            options={suppliers.map((party) => ({ value: party.partyId, label: party.displayName }))}
            onChange={setSupplierPartyId}
          />
          <TextInput
            label="Descripción"
            value={description}
            placeholder="Qué se compró o contrató"
            onChange={(event) => setDescription(event.target.value)}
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
        </FormSection>
        <FormSection title="Quién pagó">
          <div className="flex items-center gap-2">
            <SegmentedControl
              label="Quién pagó"
              value={paidBy}
              fullWidth
              onChange={(next) => {
                setPaidBy(next === "partner" ? "partner" : "company");
                if (next !== "partner") {
                  setPayerPartnerId("");
                }
              }}
              options={[
                { value: "company", label: "La empresa", icon: Wallet },
                { value: "partner", label: "Un socio", icon: UserRound },
              ]}
            />
            <InfoTooltip text={PARTNER_PAID_HELP} />
          </div>
          {paidBy === "partner" ? (
            <Select
              label="Socio que pagó"
              placeholder="Elegí un socio"
              value={payerPartnerId}
              searchable={partners.length > 5}
              emptyMessage="No hay socios activos. Se cargan en Configuración."
              options={partners.map((party) => ({
                value: party.partyId,
                label: party.displayName,
              }))}
              onChange={setPayerPartnerId}
            />
          ) : null}
        </FormSection>
        <FormSection title="Tipo de costo">
          <SegmentedControl
            label="Tipo de costo"
            value={costType}
            fullWidth
            onChange={(next) => {
              setCostType(next === "fixed" ? "fixed" : "variable");
              if (next !== "fixed") {
                setTemplateId("");
              }
            }}
            options={[
              { value: "fixed", label: COST_TYPE_LABEL.fixed },
              { value: "variable", label: COST_TYPE_LABEL.variable },
            ]}
            hint="Un gasto fijo se repite cada mes. Elegí la plantilla para contarlo en el mes."
          />
          {costType === "fixed" ? (
            <Select
              label="Plantilla de gasto fijo"
              value={templateId}
              searchable={templates.length > 8}
              searchPlaceholder="Buscar plantilla…"
              emptyMessage="No hay plantillas activas."
              options={[
                { value: "", label: "Sin plantilla" },
                ...templates.map((template) => ({
                  value: template.templateId,
                  label: template.name,
                })),
              ]}
              onChange={chooseTemplate}
            />
          ) : null}
        </FormSection>
        <FormSection title="Fechas">
          <FormGrid>
            <DateInput
              label="Fecha"
              value={expenseDate}
              onChange={(event) => setExpenseDate(event.target.value)}
            />
            <DateInput
              label="Vencimiento"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </FormGrid>
          <DateInput
            label="Fecha prevista de pago"
            value={expectedPaymentDate}
            hint="El vencimiento es el de la factura. La fecha prevista es cuándo pensás pagarla."
            onChange={(event) => setExpectedPaymentDate(event.target.value)}
          />
        </FormSection>
        <FormSection title="Comprobante e importe">
          <FormGrid>
            <SegmentedControl
              label="Factura"
              value={invoiceKind}
              fullWidth
              onChange={(next) => setInvoiceKind(next === "C" ? "C" : "A")}
              options={[
                { value: "A", label: "A", icon: FileText },
                { value: "C", label: "C", icon: Receipt },
              ]}
            />
            <CurrencyField value={currency} onChange={setCurrency} />
          </FormGrid>
          {invoiceKind === "A" ? (
            <>
              <FormGrid>
                <MoneyInput
                  label="Neto"
                  currency={currency}
                  value={net}
                  placeholder="0,00"
                  onChange={(event) => setNet(event.target.value)}
                />
                <MoneyInput
                  label="IVA"
                  currency={currency}
                  value={vat}
                  placeholder="0,00"
                  onChange={(event) => setVat(event.target.value)}
                />
              </FormGrid>
              <p className="hint">
                El IVA que cargás queda como crédito fiscal. El gasto es el neto y la deuda es neto
                más IVA. No se calcula una alícuota.
              </p>
            </>
          ) : (
            <MoneyInput
              label="Total"
              currency={currency}
              value={total}
              placeholder="0,00"
              hint="En la factura C el total es el gasto. No hay IVA computable."
              onChange={(event) => setTotal(event.target.value)}
            />
          )}
        </FormSection>
        <FormFooter
          message={message}
          summary={
            invoiceKind === "A" && netPreview !== undefined && vatPreview !== undefined ? (
              <Breakdown
                rows={[
                  { label: "Neto", value: formatArsMinor(netPreview) },
                  { label: "+ IVA", value: formatArsMinor(vatPreview) },
                  {
                    label: "= Total a pagar",
                    value: formatArsMinor((BigInt(netPreview) + BigInt(vatPreview)).toString()),
                  },
                ]}
              />
            ) : null
          }
        >
          <Button type="submit" pending={pending}>
            Cargar gasto
          </Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}

function PayForm({
  expenses,
  accounts,
  suppliers,
  submit,
  onSaved,
}: {
  expenses: ExpenseRow[];
  accounts: CatalogAccount[];
  suppliers: CatalogParty[];
  submit: (input: PaymentInput) => Promise<ExpenseOutcome>;
  onSaved: (message: string) => void;
}) {
  const [expenseId, setExpenseId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [applied, setApplied] = useState("");
  const [paymentDate, setPaymentDate] = useState(today);
  const [currency, setCurrency] = useState("ARS");
  const [note, setNote] = useState("");
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const expense = expenses.find((item) => item.expenseId === expenseId);
  const currentSignature = [
    expenseId,
    accountId,
    amount,
    applied,
    paymentDate,
    currency,
    note,
  ].join("\n");
  if (currentSignature !== signature) {
    setSignature(currentSignature);
    setCommand(newCommand());
  }

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const amountMinor = parseArsToMinor(amount);
        const appliedMinor = applied.trim() === "" ? amountMinor : parseArsToMinor(applied);
        if (
          pending ||
          expense === undefined ||
          accountId === "" ||
          amountMinor === undefined ||
          appliedMinor === undefined ||
          BigInt(appliedMinor) > BigInt(amountMinor)
        ) {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          paymentId: command.id,
          idempotencyKey: command.idempotencyKey,
          supplierPartyId: expense.supplierPartyId,
          financialAccountId: accountId,
          amountMinor,
          paymentDate,
          currency: currency.trim().toUpperCase(),
          ...(note.trim() === "" ? {} : { note: note.trim() }),
          allocations: [{ expenseId: expense.expenseId, amountMinor: appliedMinor }],
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setExpenseId("");
            setAccountId("");
            setAmount("");
            setApplied("");
            setNote("");
            setMessage("Pago guardado. Si lo reenviás igual, no se duplica.");
            onSaved("Pago guardado.");
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Pagar</legend>
        <FormSection title="Qué se paga">
          {expenses.length === 0 ? <Notice>No hay gastos con saldo para pagar.</Notice> : null}
          <Select
            label="Gasto"
            placeholder="Elegí un gasto"
            value={expenseId}
            searchable={expenses.length > 5}
            searchPlaceholder="Buscar gasto o proveedor…"
            options={expenses.map((item) => ({
              value: item.expenseId,
              label: item.description,
              description: `${supplierName(suppliers, item.supplierPartyId)} · Saldo ${formatArsMinor(item.payableOpenAmountMinor)}`,
            }))}
            onChange={(next) => {
              setExpenseId(next);
              const open = expenses.find((item) => item.expenseId === next);
              setAmount(open === undefined ? "" : amountText(open.payableOpenAmountMinor));
            }}
          />
          <Select
            label="Cuenta"
            placeholder="Elegí una cuenta"
            value={accountId}
            emptyMessage="No hay cuentas de banco o efectivo activas."
            options={accounts.map((account) => ({
              value: account.accountId,
              label: account.name,
              description: account.kind === "bank" ? "Banco" : "Efectivo",
              icon: Wallet,
            }))}
            onChange={setAccountId}
          />
        </FormSection>
        <FormSection title="Importe">
          <FormGrid>
            <MoneyInput
              label="Importe"
              currency={currency}
              value={amount}
              placeholder="0,00"
              onChange={(event) => setAmount(event.target.value)}
            />
            <MoneyInput
              label="Aplicar al gasto"
              currency={currency}
              value={applied}
              placeholder="Todo el importe"
              onChange={(event) => setApplied(event.target.value)}
            />
          </FormGrid>
          <FormGrid>
            <DateInput
              label="Fecha"
              value={paymentDate}
              onChange={(event) => setPaymentDate(event.target.value)}
            />
            <CurrencyField value={currency} onChange={setCurrency} />
          </FormGrid>
          <TextInput
            label="Nota"
            value={note}
            placeholder="Opcional"
            onChange={(event) => setNote(event.target.value)}
          />
        </FormSection>
        <p className="hint">
          El pago sale entero de la cuenta. Lo que no aplicás al gasto queda como saldo a favor del
          proveedor.
        </p>
        <FormFooter message={message}>
          <Button type="submit" pending={pending}>
            Pagar
          </Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}

function ExpenseTable({
  expenses,
  suppliers,
}: {
  expenses: LoadResult<ExpenseRow[]> | undefined;
  suppliers: CatalogParty[];
}) {
  if (expenses === undefined) {
    return <Notice>Cargando gastos…</Notice>;
  }
  if (expenses.status !== "ok") {
    return <Notice>{loadMessage(expenses)}</Notice>;
  }
  if (expenses.data.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title="Todavía no hay gastos."
        detail="Cargá la primera factura de un proveedor con “Nuevo gasto”."
      />
    );
  }
  return (
    <Table label="Gastos" compact>
      <thead>
        <tr>
          <Th>Fecha</Th>
          <Th>Proveedor</Th>
          <Th>Descripción</Th>
          <Th>Factura</Th>
          <Th>Tipo</Th>
          <Th numeric>Gasto</Th>
          <Th numeric>IVA</Th>
          <Th numeric>Deuda</Th>
          <Th numeric>Pendiente</Th>
          <Th>Estado</Th>
        </tr>
      </thead>
      <tbody>
        {expenses.data.map((expense) => (
          <tr key={expense.expenseId}>
            <Td className="whitespace-nowrap">{formatDay(expense.expenseDate)}</Td>
            <Td>
              <Truncate
                text={supplierName(suppliers, expense.supplierPartyId)}
                className="max-w-24 min-[1440px]:max-w-40 2xl:max-w-56"
              />
            </Td>
            <Td>
              <Truncate
                text={expense.description}
                className="max-w-24 min-[1440px]:max-w-48 2xl:max-w-72"
              />
            </Td>
            <Td>
              <span className="inline-flex size-6 items-center justify-center rounded-md border border-line bg-surface-sunken text-caption font-semibold text-ink-2">
                {expense.invoiceKind}
              </span>
            </Td>
            <Td>
              <Badge tone={expense.costType === "fixed" ? "info" : "neutral"}>
                {COST_TYPE_LABEL[expense.costType]}
              </Badge>
            </Td>
            <Td numeric>{formatArsMinor(expense.economicAmountMinor)}</Td>
            <Td numeric>{formatArsMinor(expense.vatAmountMinor)}</Td>
            <Td numeric className="font-semibold">
              {formatArsMinor(expense.totalAmountMinor)}
            </Td>
            <Td
              numeric
              className={openMinor(expense.payableOpenAmountMinor) ? "text-pending" : "text-ink-3"}
            >
              {formatArsMinor(expense.payableOpenAmountMinor)}
            </Td>
            <Td>
              <Badge tone={STATE_TONE[expense.paymentState]}>
                {expense.paymentState === "paid_by_partner"
                  ? `Pagado por ${expense.paidByPartnerName ?? "socio"}`
                  : STATE_LABEL[expense.paymentState]}
              </Badge>
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/** The API does not list payments yet, so this shows how much of each expense is paid. */
function PaidTable({
  expenses,
  suppliers,
}: {
  expenses: LoadResult<ExpenseRow[]> | undefined;
  suppliers: CatalogParty[];
}) {
  if (expenses === undefined) {
    return <Notice>Cargando pagos…</Notice>;
  }
  if (expenses.status !== "ok") {
    return <Notice>{loadMessage(expenses)}</Notice>;
  }
  const paid = expenses.data.filter((expense) => expense.paymentState !== "pending");
  if (paid.length === 0) {
    return <EmptyState icon={Wallet} title="Todavía no hay gastos con pagos." />;
  }
  return (
    <div className="grid gap-5">
      <Table label="Pagado por gasto" compact>
        <thead>
          <tr>
            <Th>Fecha del gasto</Th>
            <Th>Proveedor</Th>
            <Th>Descripción</Th>
            <Th numeric>Deuda</Th>
            <Th numeric>Pagado</Th>
            <Th numeric>Pendiente</Th>
          </tr>
        </thead>
        <tbody>
          {paid.map((expense) => (
            <tr key={expense.expenseId}>
              <Td className="whitespace-nowrap">{formatDay(expense.expenseDate)}</Td>
              <Td>
                <Truncate
                  text={supplierName(suppliers, expense.supplierPartyId)}
                  className="max-w-28 min-[1440px]:max-w-40 2xl:max-w-56"
                />
              </Td>
              <Td>
                <Truncate
                  text={expense.description}
                  className="max-w-32 min-[1440px]:max-w-48 2xl:max-w-72"
                />
              </Td>
              <Td numeric>{formatArsMinor(expense.totalAmountMinor)}</Td>
              <Td numeric>
                {formatArsMinor(
                  (
                    BigInt(expense.totalAmountMinor) - BigInt(expense.payableOpenAmountMinor)
                  ).toString(),
                )}
              </Td>
              <Td numeric>{formatArsMinor(expense.payableOpenAmountMinor)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <ExpensePaymentTable />
    </div>
  );
}

function ExpensePaymentTable() {
  const [rows, setRows] = useState<LoadResult<ListedExpensePayment[]> | undefined>();
  useEffect(() => {
    let active = true;
    void loadExpensePayments().then((next) => {
      if (active) {
        setRows(next);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  if (rows === undefined) {
    return <Notice>Cargando pagos registrados…</Notice>;
  }
  if (rows.status !== "ok") {
    return <Notice>{loadMessage(rows)}</Notice>;
  }
  if (rows.data.length === 0) {
    return <EmptyState title="Todavía no hay pagos registrados." />;
  }
  return (
    <Table label="Pagos registrados" compact>
      <thead>
        <tr>
          <Th>Fecha</Th>
          <Th>Gasto</Th>
          <Th>Proveedor</Th>
          <Th>Cuenta</Th>
          <Th numeric>Monto</Th>
        </tr>
      </thead>
      <tbody>
        {rows.data.map((row) => (
          <tr key={row.paymentId}>
            <Td className="whitespace-nowrap">{formatDay(row.paymentDate)}</Td>
            <Td>
              <Truncate
                text={row.expenseLabel}
                className="max-w-48 min-[1440px]:max-w-64 2xl:max-w-96"
              />
            </Td>
            <Td>
              <Truncate text={row.supplierName} className="max-w-40 2xl:max-w-56" />
            </Td>
            <Td>
              <Truncate text={row.accountName} className="max-w-40 2xl:max-w-56" />
            </Td>
            <Td numeric>{formatArsMinor(row.amountMinor)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function supplierName(suppliers: CatalogParty[], supplierPartyId: string): string {
  return (
    suppliers.find((party) => party.partyId === supplierPartyId)?.displayName ?? supplierPartyId
  );
}

function outcomeMessage(outcome: Exclude<ExpenseOutcome, "ok">): string {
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

function amountText(minor: string): string {
  return formatArsMinor(minor).replace("$ ", "");
}

function openMinor(value: string): boolean {
  return /^\d+$/.test(value) && BigInt(value) > 0n;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function newCommand(): { id: string; idempotencyKey: string } {
  return { id: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() };
}
