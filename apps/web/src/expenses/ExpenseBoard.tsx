import { FileText, Plus, Receipt, Wallet } from "lucide-react";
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
  PageHeader,
  SegmentedControl,
  Select,
  Table,
  Tabs,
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
import {
  confirmExpense,
  loadExpenseAccounts,
  loadExpensePayments,
  loadExpenses,
  loadExpenseSession,
  type ListedExpensePayment,
  loadExpenseSuppliers,
  recordPayment,
  type ExpenseOutcome,
} from "./load.js";
import type { ExpenseInput, ExpenseRow, ExpenseSession, PaymentInput } from "./types.js";

const STATE_LABEL = {
  pending: "Pendiente",
  partial: "Parcial",
  paid: "Pagada",
} as const;

const STATE_TONE = {
  pending: "warning",
  partial: "info",
  paid: "success",
} as const;

const CATEGORIES = [
  "Mercadería",
  "Insumos",
  "Servicios",
  "Alquiler",
  "Sueldos",
  "Impuestos",
  "Fletes",
  "Mantenimiento",
  "Otros",
];

interface ExpenseBoardProps {
  loadExpenses?: () => Promise<LoadResult<ExpenseRow[]>>;
  loadSuppliers?: () => Promise<LoadResult<CatalogParty[]>>;
  loadAccounts?: () => Promise<LoadResult<CatalogAccount[]>>;
  session?: () => Promise<ExpenseSession>;
  confirmExpense?: typeof confirmExpense;
  recordPayment?: typeof recordPayment;
  layout?: "inline" | "drawers";
  initialTab?: string | null;
  initialDrawer?: string | null;
}

export function ExpenseBoard({
  loadExpenses: readExpenses = loadExpenses,
  loadSuppliers: readSuppliers = loadExpenseSuppliers,
  loadAccounts: readAccounts = loadExpenseAccounts,
  session = loadExpenseSession,
  confirmExpense: saveExpense = confirmExpense,
  recordPayment: savePayment = recordPayment,
  layout = "inline",
  initialTab = null,
  initialDrawer = null,
}: ExpenseBoardProps) {
  const [expenses, setExpenses] = useState<LoadResult<ExpenseRow[]> | undefined>();
  const [suppliers, setSuppliers] = useState<LoadResult<CatalogParty[]> | undefined>();
  const [accounts, setAccounts] = useState<LoadResult<CatalogAccount[]> | undefined>();
  const [write, setWrite] = useState<ExpenseSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState(initialTab === "pagos" ? "pagos" : "gastos");
  const [drawer, setDrawer] = useState<"gasto" | "pago" | null>(
    initialDrawer === "gasto" || initialDrawer === "pago" ? initialDrawer : null,
  );
  const toast = useToast();

  useEffect(() => {
    let active = true;
    void Promise.all([readExpenses(), readSuppliers(), readAccounts()]).then(
      ([nextExpenses, nextSuppliers, nextAccounts]) => {
        if (!active) {
          return;
        }
        setExpenses(nextExpenses);
        setSuppliers(nextSuppliers);
        setAccounts(nextAccounts);
      },
    );
    return () => {
      active = false;
    };
  }, [readExpenses, readSuppliers, readAccounts, version]);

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

  const expenseForm = (onSaved: (message: string) => void) =>
    canWrite && ready !== undefined && suppliers?.status === "ok" ? (
      <ExpenseForm
        suppliers={suppliers.data.filter((party) => party.status === "active")}
        categories={[...new Set([...CATEGORIES, ...usedCategories])]}
        submit={(input) => saveExpense(ready.csrfToken, input)}
        onSaved={onSaved}
      />
    ) : null;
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
        <PageHeader
          title="Gastos"
          description="Gastos confirmados y lo que todavía falta pagar."
          actions={
            canWrite ? (
              <>
                <Button variant="secondary" icon={Wallet} onClick={() => setDrawer("pago")}>
                  Registrar pago
                </Button>
                <Button icon={Plus} onClick={() => setDrawer("gasto")}>
                  Nuevo gasto
                </Button>
              </>
            ) : undefined
          }
        />
        <Tabs
          label="Gastos"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "gastos", label: "Gastos" },
            { id: "pagos", label: "Pagos" },
          ]}
        />
        <div className="mt-5">
          {tab === "gastos" ? (
            <ExpenseTable expenses={expenses} suppliers={supplierRows} />
          ) : (
            <PaidTable expenses={expenses} suppliers={supplierRows} />
          )}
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
      <PageHeader title="Gastos" description="Gastos confirmados y lo que todavía falta pagar." />
      {expenseForm(reload)}
      {payForm(reload)}
      <ExpenseTable expenses={expenses} suppliers={supplierRows} />
      <p className="hint">
        La factura A deja el IVA ingresado como crédito fiscal. La factura C toma el total como
        gasto, sin IVA computable. El pago sale de un banco o del efectivo. El canje no es un pago.
      </p>
    </div>
  );
}

function ExpenseForm({
  suppliers,
  categories,
  submit,
  onSaved,
}: {
  suppliers: CatalogParty[];
  categories: string[];
  submit: (input: ExpenseInput) => Promise<ExpenseOutcome>;
  onSaved: (message: string) => void;
}) {
  const [supplierPartyId, setSupplierPartyId] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [expenseDate, setExpenseDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [expectedPaymentDate, setExpectedPaymentDate] = useState(today);
  const [currency, setCurrency] = useState("ARS");
  const [invoiceKind, setInvoiceKind] = useState<"A" | "C">("A");
  const [net, setNet] = useState("");
  const [vat, setVat] = useState("");
  const [total, setTotal] = useState("");
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const currentSignature = [
    supplierPartyId,
    description,
    category,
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
        if (pending || supplierPartyId === "" || description.trim() === "" || !amounts) {
          setMessage("Revisá los datos.");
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
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setSupplierPartyId("");
            setDescription("");
            setCategory("");
            setNet("");
            setVat("");
            setTotal("");
            setMessage("Gasto cargado. Si lo reenviás igual, no se duplica.");
            onSaved("Gasto cargado.");
            return;
          }
          setMessage(outcomeMessage(outcome));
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
                {STATE_LABEL[expense.paymentState]}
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
