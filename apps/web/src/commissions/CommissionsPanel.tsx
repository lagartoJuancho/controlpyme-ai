import { useEffect, useState } from "react";
import { Button, Drawer, Tabs } from "../components/ui/index.js";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogAccount, LoadResult } from "../catalog/types.js";
import { argentinaToday } from "../dashboard/range.js";
import { formatArsMinor } from "../money/format-ars.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import "../catalog/catalog.css";
import {
  loadCommissionAccounts,
  loadCommissionSession,
  loadSaleCommissions,
  loadSellerRates,
  recordCommissionPayment,
  setSellerRate,
} from "./load.js";
import type {
  CommissionOutcome,
  CommissionSession,
  PaymentInput,
  RateInput,
  SaleCommission,
  SellerRate,
} from "./types.js";

const PERCENT = /^(?:100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/;

interface CommissionsPanelProps {
  loadRates?: () => Promise<LoadResult<SellerRate[]>>;
  loadCommissions?: () => Promise<LoadResult<SaleCommission[]>>;
  loadAccounts?: () => Promise<LoadResult<CatalogAccount[]>>;
  session?: () => Promise<CommissionSession>;
  saveRate?: (csrfToken: string, input: RateInput) => Promise<CommissionOutcome>;
  savePayment?: (csrfToken: string, input: PaymentInput) => Promise<CommissionOutcome>;
  mode?: "all" | "operations" | "rates";
}

export function CommissionsPanel({
  loadRates: readRates = loadSellerRates,
  loadCommissions: readCommissions = loadSaleCommissions,
  loadAccounts: readAccounts = loadCommissionAccounts,
  session = loadCommissionSession,
  saveRate = setSellerRate,
  savePayment = recordCommissionPayment,
  mode = "all",
}: CommissionsPanelProps) {
  const [rates, setRates] = useState<LoadResult<SellerRate[]> | undefined>();
  const [commissions, setCommissions] = useState<LoadResult<SaleCommission[]> | undefined>();
  const [accounts, setAccounts] = useState<LoadResult<CatalogAccount[]> | undefined>();
  const [write, setWrite] = useState<CommissionSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState<"devengadas" | "pagos">("devengadas");
  const [payOpen, setPayOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([readRates(), readCommissions(), readAccounts(), session()]).then(
      ([nextRates, nextCommissions, nextAccounts, nextSession]) => {
        if (!active) {
          return;
        }
        setRates(nextRates);
        setCommissions(nextCommissions);
        setAccounts(nextAccounts);
        setWrite(nextSession);
      },
    );
    return () => {
      active = false;
    };
  }, [readRates, readCommissions, readAccounts, session, version]);

  const canWrite =
    write.status === "ready" && (write.role === "ADMIN" || write.role === "OPERATOR");
  const payableAccounts =
    accounts?.status === "ok"
      ? accounts.data.filter(
          (account) =>
            account.status === "active" &&
            account.movesCash &&
            account.currency === "ARS" &&
            (account.kind === "bank" || account.kind === "cash"),
        )
      : [];
  const pending =
    commissions?.status === "ok"
      ? commissions.data.filter((row) => row.pendingAmountMinor !== "0")
      : [];

  return (
    <div className="catalog-page">
      <h1>Comisiones</h1>
      <p className="catalog-lead">
        Comisiones de vendedores sobre el neto de la venta confirmada, sin IVA. El porcentaje queda
        guardado en la venta.
      </p>
      {mode === "operations" ? (
        <Tabs
          label="Comisiones"
          value={tab}
          onChange={(id) => setTab(id === "pagos" ? "pagos" : "devengadas")}
          tabs={[
            { id: "devengadas", label: "Devengadas" },
            { id: "pagos", label: "Pagos" },
          ]}
        />
      ) : null}
      {rates === undefined || commissions === undefined ? (
        <p className="catalog-message">Cargando comisiones…</p>
      ) : null}
      {rates !== undefined && rates.status !== "ok" ? (
        <p className="catalog-message">{loadMessage(rates)}</p>
      ) : null}
      {commissions !== undefined && commissions.status !== "ok" ? (
        <p className="catalog-message">{loadMessage(commissions)}</p>
      ) : null}
      {mode === "operations" && write.status === "ready" && write.role === "ADMIN" ? (
        <p className="catalog-note">
          El porcentaje de cada vendedor se configura en{" "}
          <a href="/configuracion?seccion=vendedores">Configuración</a>.
        </p>
      ) : null}
      {mode !== "operations" && rates?.status === "ok" ? (
        <section className="catalog-section" aria-label="Porcentajes">
          <h2>Porcentaje por vendedor</h2>
          <table className="catalog-table">
            <thead>
              <tr>
                <th>Vendedor</th>
                <th>Porcentaje</th>
              </tr>
            </thead>
            <tbody>
              {rates.data.map((rate) => (
                <tr key={rate.sellerPartyId}>
                  <td>{rate.displayName}</td>
                  <td>{rate.commissionPercent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          {canWrite && write.status === "ready" ? (
            <RateForm
              rates={rates.data}
              csrfToken={write.csrfToken}
              save={saveRate}
              onSaved={() => setVersion((value) => value + 1)}
            />
          ) : null}
        </section>
      ) : null}
      {mode !== "rates" && commissions?.status === "ok" ? (
        <section className="catalog-section" aria-label="Devengadas">
          <h2>Devengadas</h2>
          {mode === "operations" && tab === "pagos" ? (
            <p className="catalog-note">Los pagos salen de un banco o del efectivo.</p>
          ) : commissions.data.length === 0 ? (
            <p className="catalog-note">No hay comisiones devengadas.</p>
          ) : (
            <table className="catalog-table">
              <thead>
                <tr>
                  <th>Venta</th>
                  <th>Vendedor</th>
                  <th className="catalog-amount">Neto</th>
                  <th>%</th>
                  <th className="catalog-amount">Devengada</th>
                  <th className="catalog-amount">Pagada</th>
                  <th className="catalog-amount">Pendiente</th>
                </tr>
              </thead>
              <tbody>
                {commissions.data.map((row) => (
                  <tr key={row.saleCommissionId}>
                    <td>
                      {row.saleDate} · {row.description}
                    </td>
                    <td>{row.sellerName}</td>
                    <td className="catalog-amount">{formatArsMinor(row.netAmountMinor)}</td>
                    <td>{row.commissionPercent}%</td>
                    <td className="catalog-amount">{formatArsMinor(row.accruedAmountMinor)}</td>
                    <td className="catalog-amount">{formatArsMinor(row.paidAmountMinor)}</td>
                    <td className="catalog-amount">{formatArsMinor(row.pendingAmountMinor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {mode === "operations" && canWrite && write.status === "ready" ? (
            <Button onClick={() => setPayOpen(true)}>Registrar pago</Button>
          ) : null}
          {mode !== "operations" && canWrite && write.status === "ready" && pending.length > 0 ? (
            <PaymentForm
              commissions={pending}
              accounts={payableAccounts}
              csrfToken={write.csrfToken}
              save={savePayment}
              onSaved={() => setVersion((value) => value + 1)}
            />
          ) : null}
        </section>
      ) : null}
      <Drawer open={payOpen} title="Registrar pago" onClose={() => setPayOpen(false)}>
        {canWrite && write.status === "ready" && pending.length > 0 ? (
          <PaymentForm
            commissions={pending}
            accounts={payableAccounts}
            csrfToken={write.csrfToken}
            save={savePayment}
            onSaved={() => setVersion((value) => value + 1)}
          />
        ) : null}
      </Drawer>
    </div>
  );
}

function RateForm({
  rates,
  csrfToken,
  save,
  onSaved,
}: {
  rates: readonly SellerRate[];
  csrfToken: string;
  save: (csrfToken: string, input: RateInput) => Promise<CommissionOutcome>;
  onSaved: () => void;
}) {
  const [sellerPartyId, setSellerPartyId] = useState(rates[0]?.sellerPartyId ?? "");
  const [percent, setPercent] = useState("");
  const [command, setCommand] = useState(() => crypto.randomUUID());
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const current = `${sellerPartyId}\n${percent}`;
  if (current !== signature) {
    setSignature(current);
    setCommand(crypto.randomUUID());
  }
  return (
    <form
      className="catalog-form"
      onSubmit={(event) => {
        event.preventDefault();
        const commissionPercent = percent.trim();
        if (pending || sellerPartyId === "" || !PERCENT.test(commissionPercent)) {
          setMessage("Revisá el porcentaje. Va de 0 a 100, con hasta dos decimales.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void save(csrfToken, { sellerPartyId, commissionPercent, idempotencyKey: command }).then(
          (outcome) => {
            setPending(false);
            if (outcome === "ok") {
              setPercent("");
              setMessage("Porcentaje guardado. Las ventas ya confirmadas no cambian.");
              onSaved();
              return;
            }
            setMessage(outcomeMessage(outcome));
          },
        );
      }}
    >
      <fieldset>
        <legend>Configurar porcentaje</legend>
        <label>
          Vendedor
          <select
            name="sellerPartyId"
            value={sellerPartyId}
            onChange={(event) => setSellerPartyId(event.target.value)}
          >
            {rates.map((rate) => (
              <option key={rate.sellerPartyId} value={rate.sellerPartyId}>
                {rate.displayName}
              </option>
            ))}
          </select>
        </label>
        <label>
          Porcentaje
          <input
            name="commissionPercent"
            inputMode="decimal"
            value={percent}
            required
            onChange={(event) => setPercent(event.target.value)}
          />
        </label>
        <button type="submit" disabled={pending}>
          Guardar porcentaje
        </button>
      </fieldset>
      {message === undefined ? null : <p className="catalog-message">{message}</p>}
    </form>
  );
}

function PaymentForm({
  commissions,
  accounts,
  csrfToken,
  save,
  onSaved,
}: {
  commissions: readonly SaleCommission[];
  accounts: readonly CatalogAccount[];
  csrfToken: string;
  save: (csrfToken: string, input: PaymentInput) => Promise<CommissionOutcome>;
  onSaved: () => void;
}) {
  const [saleCommissionId, setSaleCommissionId] = useState(commissions[0]?.saleCommissionId ?? "");
  const [financialAccountId, setFinancialAccountId] = useState(accounts[0]?.accountId ?? "");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(argentinaToday);
  const [command, setCommand] = useState(newPayment);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const current = `${saleCommissionId}\n${financialAccountId}\n${amount}\n${paymentDate}`;
  if (current !== signature) {
    setSignature(current);
    setCommand(newPayment());
  }
  return (
    <form
      className="catalog-form"
      onSubmit={(event) => {
        event.preventDefault();
        const amountMinor = parseArsToMinor(amount);
        if (
          pending ||
          saleCommissionId === "" ||
          financialAccountId === "" ||
          amountMinor === undefined ||
          !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)
        ) {
          setMessage("Revisá la comisión, la cuenta, el importe y la fecha.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void save(csrfToken, {
          paymentId: command.paymentId,
          saleCommissionId,
          financialAccountId,
          amountMinor,
          paymentDate,
          currency: "ARS",
          idempotencyKey: command.idempotencyKey,
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setAmount("");
            setMessage("Pago registrado. Sale de la caja y no genera crédito fiscal de IVA.");
            onSaved();
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Registrar pago</legend>
        <label>
          Comisión
          <select
            name="saleCommissionId"
            value={saleCommissionId}
            onChange={(event) => setSaleCommissionId(event.target.value)}
          >
            {commissions.map((row) => (
              <option key={row.saleCommissionId} value={row.saleCommissionId}>
                {row.sellerName} · {row.description} · pendiente{" "}
                {formatArsMinor(row.pendingAmountMinor)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Cuenta
          <select
            name="financialAccountId"
            value={financialAccountId}
            onChange={(event) => setFinancialAccountId(event.target.value)}
          >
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
            name="amount"
            inputMode="decimal"
            value={amount}
            required
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label>
          Fecha
          <input
            name="paymentDate"
            type="date"
            value={paymentDate}
            required
            onChange={(event) => setPaymentDate(event.target.value)}
          />
        </label>
        <button type="submit" disabled={pending || accounts.length === 0}>
          Registrar pago
        </button>
      </fieldset>
      {message === undefined ? null : <p className="catalog-message">{message}</p>}
    </form>
  );
}

function newPayment(): { paymentId: string; idempotencyKey: string } {
  return { paymentId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() };
}

function outcomeMessage(outcome: Exclude<CommissionOutcome, "ok">): string {
  if (outcome === "invalid") {
    return "Revisá los datos.";
  }
  if (outcome === "conflict") {
    return "Esa operación ya se envió con otros datos.";
  }
  if (outcome === "forbidden") {
    return "No tenés permiso para esta operación.";
  }
  return "No pudimos guardar la operación.";
}
