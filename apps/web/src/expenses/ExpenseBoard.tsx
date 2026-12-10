import { useEffect, useState } from "react";
import { Button, Drawer, PageHeader, Tabs } from "../components/ui/index.js";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogAccount, CatalogParty, LoadResult } from "../catalog/types.js";
import { formatArsMinor } from "../money/format-ars.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import "../catalog/catalog.css";
import {
  confirmExpense,
  loadExpenseAccounts,
  loadExpenses,
  loadExpenseSession,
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
  const openExpenses =
    expenses?.status === "ok"
      ? expenses.data.filter((expense) => openMinor(expense.payableOpenAmountMinor))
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

  const [tab, setTab] = useState(initialTab === "pagos" ? "pagos" : "gastos");
  const [drawer, setDrawer] = useState<"gasto" | "pago" | null>(
    initialDrawer === "gasto" || initialDrawer === "pago" ? initialDrawer : null,
  );

  if (layout === "drawers") {
    return (
      <div>
        <PageHeader
          title="Gastos"
          description="Gastos confirmados y lo que todavía falta pagar."
          actions={
            canWrite ? (
              <>
                <Button onClick={() => setDrawer("gasto")}>Nuevo gasto</Button>
                <Button onClick={() => setDrawer("pago")}>Registrar pago</Button>
              </>
            ) : null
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
        <div className="mt-4">
          <ExpenseTable
            expenses={expenses}
            suppliers={suppliers?.status === "ok" ? suppliers.data : []}
          />
        </div>
        <Drawer open={drawer === "gasto"} title="Nuevo gasto" onClose={() => setDrawer(null)}>
          {canWrite && ready !== undefined && suppliers?.status === "ok" ? (
            <ExpenseForm
              suppliers={suppliers.data.filter((party) => party.status === "active")}
              submit={(input) => saveExpense(ready.csrfToken, input)}
              onSaved={() => setVersion((current) => current + 1)}
            />
          ) : null}
        </Drawer>
        <Drawer open={drawer === "pago"} title="Registrar pago" onClose={() => setDrawer(null)}>
          {canWrite && ready !== undefined ? (
            <PayForm
              expenses={openExpenses}
              accounts={moneyAccounts}
              suppliers={suppliers?.status === "ok" ? suppliers.data : []}
              submit={(input) => savePayment(ready.csrfToken, input)}
              onSaved={() => setVersion((current) => current + 1)}
            />
          ) : null}
        </Drawer>
      </div>
    );
  }

  return (
    <div className="catalog-page">
      <h1>Gastos</h1>
      <p className="catalog-lead">Gastos confirmados y lo que todavía falta pagar.</p>
      {canWrite && ready !== undefined && suppliers?.status === "ok" ? (
        <ExpenseForm
          suppliers={suppliers.data.filter((party) => party.status === "active")}
          submit={(input) => saveExpense(ready.csrfToken, input)}
          onSaved={() => setVersion((current) => current + 1)}
        />
      ) : null}
      {canWrite && ready !== undefined ? (
        <PayForm
          expenses={openExpenses}
          accounts={moneyAccounts}
          suppliers={suppliers?.status === "ok" ? suppliers.data : []}
          submit={(input) => savePayment(ready.csrfToken, input)}
          onSaved={() => setVersion((current) => current + 1)}
        />
      ) : null}
      <ExpenseTable
        expenses={expenses}
        suppliers={suppliers?.status === "ok" ? suppliers.data : []}
      />
      <p className="catalog-note">
        La factura A deja el IVA ingresado como crédito fiscal. La factura C toma el total como
        gasto, sin IVA computable. El pago sale de un banco o del efectivo. El canje no es un pago.
      </p>
    </div>
  );
}

function ExpenseForm({
  suppliers,
  submit,
  onSaved,
}: {
  suppliers: CatalogParty[];
  submit: (input: ExpenseInput) => Promise<ExpenseOutcome>;
  onSaved: () => void;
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

  return (
    <form
      className="catalog-form"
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
            onSaved();
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Cargar gasto</legend>
        <PartySelect
          label="Proveedor"
          value={supplierPartyId}
          parties={suppliers}
          onChange={setSupplierPartyId}
        />
        <label>
          Descripción
          <input value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <label>
          Categoría
          <input value={category} onChange={(event) => setCategory(event.target.value)} />
        </label>
        <label>
          Fecha
          <input
            type="date"
            value={expenseDate}
            onChange={(event) => setExpenseDate(event.target.value)}
          />
        </label>
        <label>
          Vencimiento
          <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
        <label>
          Fecha de pago
          <input
            type="date"
            value={expectedPaymentDate}
            onChange={(event) => setExpectedPaymentDate(event.target.value)}
          />
        </label>
        <label>
          Moneda
          <input
            value={currency}
            maxLength={3}
            onChange={(event) => setCurrency(event.target.value.toUpperCase())}
          />
        </label>
        <label>
          Factura
          <select
            value={invoiceKind}
            onChange={(event) => setInvoiceKind(event.target.value === "C" ? "C" : "A")}
          >
            <option value="A">A</option>
            <option value="C">C</option>
          </select>
        </label>
        {invoiceKind === "A" ? (
          <>
            <label>
              Neto
              <input
                value={net}
                inputMode="decimal"
                onChange={(event) => setNet(event.target.value)}
              />
            </label>
            <label>
              IVA
              <input
                value={vat}
                inputMode="decimal"
                onChange={(event) => setVat(event.target.value)}
              />
            </label>
            <p className="catalog-note">
              El IVA que cargás queda como crédito fiscal. El gasto es el neto y la deuda es neto
              más IVA. No se calcula una alícuota.
            </p>
          </>
        ) : (
          <>
            <label>
              Total
              <input
                value={total}
                inputMode="decimal"
                onChange={(event) => setTotal(event.target.value)}
              />
            </label>
            <p className="catalog-note">
              En la factura C el total es el gasto. No hay IVA computable.
            </p>
          </>
        )}
        <button type="submit" disabled={pending}>
          Cargar gasto
        </button>
        {message === undefined ? null : <p className="catalog-message">{message}</p>}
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
  onSaved: () => void;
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
      className="catalog-form"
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
            onSaved();
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Pagar</legend>
        <label>
          Gasto
          <select value={expenseId} onChange={(event) => setExpenseId(event.target.value)}>
            <option value="">Elegí un gasto</option>
            {expenses.map((item) => (
              <option key={item.expenseId} value={item.expenseId}>
                {item.description} · {supplierName(suppliers, item.supplierPartyId)} ·{" "}
                {formatArsMinor(item.payableOpenAmountMinor)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Cuenta
          <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
            <option value="">Elegí una cuenta</option>
            {accounts.map((account) => (
              <option key={account.accountId} value={account.accountId}>
                {account.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Importe
          <input
            value={amount}
            inputMode="decimal"
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label>
          Aplicar al gasto
          <input
            value={applied}
            inputMode="decimal"
            onChange={(event) => setApplied(event.target.value)}
          />
        </label>
        <label>
          Fecha
          <input
            type="date"
            value={paymentDate}
            onChange={(event) => setPaymentDate(event.target.value)}
          />
        </label>
        <label>
          Moneda
          <input
            value={currency}
            maxLength={3}
            onChange={(event) => setCurrency(event.target.value.toUpperCase())}
          />
        </label>
        <label>
          Nota
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <p className="catalog-note">
          El pago sale entero de la cuenta. Lo que no aplicás al gasto queda como saldo a favor del
          proveedor.
        </p>
        <button type="submit" disabled={pending}>
          Pagar
        </button>
        {message === undefined ? null : <p className="catalog-message">{message}</p>}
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
  return (
    <section>
      <h2>Listado</h2>
      {expenses === undefined ? null : expenses.status === "ok" ? (
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Proveedor</th>
              <th>Descripción</th>
              <th>Factura</th>
              <th>Gasto</th>
              <th>IVA</th>
              <th>Deuda</th>
              <th>Pendiente</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {expenses.data.map((expense) => (
              <tr key={expense.expenseId}>
                <td>{expense.expenseDate}</td>
                <td>{supplierName(suppliers, expense.supplierPartyId)}</td>
                <td>{expense.description}</td>
                <td>{expense.invoiceKind}</td>
                <td className="catalog-amount">{formatArsMinor(expense.economicAmountMinor)}</td>
                <td className="catalog-amount">{formatArsMinor(expense.vatAmountMinor)}</td>
                <td className="catalog-amount">{formatArsMinor(expense.totalAmountMinor)}</td>
                <td className="catalog-amount">{formatArsMinor(expense.payableOpenAmountMinor)}</td>
                <td>{STATE_LABEL[expense.paymentState]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>{loadMessage(expenses)}</p>
      )}
    </section>
  );
}

function PartySelect({
  label,
  value,
  parties,
  onChange,
}: {
  label: string;
  value: string;
  parties: Array<{ partyId: string; displayName: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Elegí un proveedor</option>
        {parties.map((party) => (
          <option key={party.partyId} value={party.partyId}>
            {party.displayName}
          </option>
        ))}
      </select>
    </label>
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

function openMinor(value: string): boolean {
  return /^\d+$/.test(value) && BigInt(value) > 0n;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function newCommand(): { id: string; idempotencyKey: string } {
  return { id: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() };
}
