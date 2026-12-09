import { useEffect, useState, type ReactNode } from "react";
import { loadMessage } from "../catalog/messages.js";
import { formatArsMinor, formatUsdMinor } from "../money/format-ars.js";
import "../catalog/catalog.css";
import { loadDashboard, type OperationalDashboard } from "./load.js";
import { argentinaToday, formatDay, monthStart } from "./range.js";

interface DashboardProps {
  load?: (
    from: string,
    to: string,
  ) => Promise<
    | { status: "ok"; data: OperationalDashboard }
    | { status: "unauthorized" | "forbidden" | "error" }
  >;
  today?: string;
}

export function Dashboard({ load = loadDashboard, today = argentinaToday() }: DashboardProps) {
  const [from, setFrom] = useState(monthStart(today));
  const [to, setTo] = useState(today);
  const [view, setView] = useState<Awaited<ReturnType<typeof load>> | undefined>();

  useEffect(() => {
    let active = true;
    void load(from, to).then((next) => {
      if (active) {
        setView(next);
      }
    });
    return () => {
      active = false;
    };
  }, [load, from, to]);

  return (
    <div className="catalog-page">
      <h1>Inicio</h1>
      <p className="catalog-lead">
        Situación de la empresa del {formatDay(from)} al {formatDay(to)}. Las ventas confirmadas
        siguen sin facturar.
      </p>
      <form className="dashboard-range" onSubmit={(event) => event.preventDefault()}>
        <button type="button" onClick={() => setRange(setFrom, setTo, today, today)}>
          Hoy
        </button>
        <button type="button" onClick={() => setRange(setFrom, setTo, monthStart(today), today)}>
          Mes en curso
        </button>
        <label>
          Desde
          <input
            type="date"
            value={from}
            max={to}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          Hasta
          <input
            type="date"
            value={to}
            min={from}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
      </form>
      {view === undefined ? <p className="catalog-message">Cargando inicio…</p> : null}
      {view !== undefined && view.status !== "ok" ? (
        <p className="catalog-message">{loadMessage(view)}</p>
      ) : null}
      {view !== undefined && view.status === "ok" ? <Figures dashboard={view.data} /> : null}
    </div>
  );
}

function setRange(
  setFrom: (value: string) => void,
  setTo: (value: string) => void,
  from: string,
  to: string,
) {
  setFrom(from);
  setTo(to);
}

function Figures({ dashboard }: { dashboard: OperationalDashboard }) {
  const seller = dashboard.scope === "seller";
  return (
    <>
      {seller ? (
        <p className="catalog-note">
          Ves tus ventas, los cobros imputados a esas ventas y tus comisiones.
        </p>
      ) : null}
      <div className="dashboard-grid">
        <Card title="Ventas confirmadas" note="Todavía sin facturar.">
          <Line label="Neto" amount={dashboard.sales.netAmountMinor} />
          <Line label="IVA" amount={dashboard.sales.vatAmountMinor} />
          <Line label="Total" amount={dashboard.sales.totalAmountMinor} />
        </Card>
        <Card
          title="Cobrado"
          note={seller ? "Imputado a tus ventas del período." : "Incluye cobros sin imputar."}
          amount={dashboard.collectedAmountMinor}
        />
        <Card
          title="Cuentas por cobrar pendientes"
          note={`Al ${formatDay(dashboard.to)}.`}
          amount={dashboard.receivableOpenAmountMinor}
        />
        <Card
          title="Comisiones"
          note={
            seller
              ? "Las tuyas. Devengadas y pagadas del período. Pendiente al cierre."
              : "Devengadas y pagadas del período. Pendiente al cierre."
          }
        >
          <Line label="Devengadas" amount={dashboard.commissions.accruedAmountMinor} />
          <Line label="Pagadas" amount={dashboard.commissions.paidAmountMinor} />
          <Line label="Pendientes" amount={dashboard.commissions.pendingAmountMinor} />
          <a href="/comisiones">Ver comisiones</a>
        </Card>
        <Card
          title="Cheques en cartera"
          note={
            seller
              ? "Los tuyos, todavía sin acreditar."
              : "Todavía sin acreditar. No entran en la caja."
          }
          amount={dashboard.checksInPortfolioAmountMinor}
        >
          <a href="/cheques">Ver cheques</a>
        </Card>
        <Card
          title="Retenciones"
          note={
            seller
              ? "Las de tus cobros que siguen vigentes. No entran en la caja."
              : "Acumuladas y vigentes. No entran en la caja."
          }
          amount={dashboard.withholdingsAmountMinor}
        />
        {dashboard.economicExpenseAmountMinor !== undefined ? (
          <Card
            title="Gastos"
            note="Neto del período. En una factura A el IVA no es gasto."
            amount={dashboard.economicExpenseAmountMinor}
          />
        ) : null}
        {dashboard.paidAmountMinor !== undefined ? (
          <Card
            title="Pagado"
            note="Incluye pagos sin imputar."
            amount={dashboard.paidAmountMinor}
          />
        ) : null}
        {dashboard.payableOpenAmountMinor !== undefined ? (
          <Card
            title="Cuentas por pagar pendientes"
            note={`Al ${formatDay(dashboard.to)}.`}
            amount={dashboard.payableOpenAmountMinor}
          />
        ) : null}
        {dashboard.partnerWithdrawalsAmountMinor !== undefined &&
        dashboard.partnerWithdrawalsUsdAmountMinor !== undefined &&
        dashboard.partnerWithdrawalsMissingQuoteCount !== undefined ? (
          <Card
            title="Retiros de socios"
            note="Del período, en pesos."
            amount={dashboard.partnerWithdrawalsAmountMinor}
          >
            <p>
              {formatUsdMinor(dashboard.partnerWithdrawalsUsdAmountMinor)}.{" "}
              {dashboard.partnerWithdrawalsMissingQuoteCount} sin cotización.
            </p>
          </Card>
        ) : null}
        {dashboard.pendingReviewCount !== undefined ? (
          <Card title="Cola de revisión" note="Ahora, sin filtrar por el rango.">
            <p className="dashboard-count">{dashboard.pendingReviewCount}</p>
            <a href="/revision">Abrir la cola</a>
          </Card>
        ) : null}
        {dashboard.pendingProposalCount !== undefined ? (
          <Card title="Borradores de venta" note="Ahora, sin filtrar por el rango.">
            <p className="dashboard-count">{dashboard.pendingProposalCount}</p>
            <a href="/ventas">Abrir ventas</a>
          </Card>
        ) : null}
      </div>
      {dashboard.cashAccounts !== undefined && dashboard.cashIncludedAmountMinor !== undefined ? (
        <section className="catalog-section" aria-label="Caja">
          <h2>Caja por cuenta</h2>
          <p className="catalog-lead">
            Saldo al {formatDay(dashboard.to)}. El total suma solo las cuentas incluidas en la caja.
          </p>
          <p className="cash-total-value">{formatArsMinor(dashboard.cashIncludedAmountMinor)}</p>
          <table className="catalog-table">
            <thead>
              <tr>
                <th>Cuenta</th>
                <th>Tipo</th>
                <th>En la caja</th>
                <th className="catalog-amount">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.cashAccounts.map((account) => (
                <tr key={account.accountId}>
                  <td>{account.name}</td>
                  <td>{account.kind === "bank" ? "Banco" : "Efectivo"}</td>
                  <td>{account.includedInCash ? "Sí" : "No"}</td>
                  <td className="catalog-amount">{formatArsMinor(account.balanceMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="catalog-note">
            Incluye saldos iniciales, cobros, pagos, pagos de comisiones, retiros y transferencias
            confirmados. <a href="/caja">Ver caja</a>
          </p>
        </section>
      ) : null}
      {dashboard.estimatedVat !== undefined ? (
        <section className="dashboard-card dashboard-estimate" aria-label="IVA estimado">
          <h2>IVA estimado</h2>
          <p>
            No es una obligación fiscal confirmada. El débito es el IVA de ventas todavía sin
            facturar.
          </p>
          <Line label="Débito potencial" amount={dashboard.estimatedVat.debitAmountMinor} />
          <Line label="Crédito de facturas A" amount={dashboard.estimatedVat.creditAmountMinor} />
          <Line label="Estimado" amount={dashboard.estimatedVat.netAmountMinor} />
        </section>
      ) : null}
    </>
  );
}

function Card({
  title,
  note,
  amount,
  children,
}: {
  title: string;
  note: string;
  amount?: string;
  children?: ReactNode;
}) {
  return (
    <section className="dashboard-card">
      <h2>{title}</h2>
      <p>{note}</p>
      {amount !== undefined ? <p className="dashboard-amount">{formatArsMinor(amount)}</p> : null}
      {children}
    </section>
  );
}

function Line({ label, amount }: { label: string; amount: string }) {
  return (
    <p className="dashboard-line">
      <span>{label}</span>
      <span>{formatArsMinor(amount)}</span>
    </p>
  );
}
