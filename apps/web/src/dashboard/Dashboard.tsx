import { useEffect, useState } from "react";
import { loadMessage } from "../catalog/messages.js";
import { Badge, Card, KpiCard, Notice, Td, Th } from "../components/ui/index.js";
import { formatArsMinor, formatUsdMinor } from "../money/format-ars.js";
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

  const monthActive = from === monthStart(today) && to === today;
  const todayActive = from === today && to === today;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Buenos días</h1>
          <p className="mt-1 text-sm text-[#6B6578]">
            Situación de la empresa del {formatDay(from)} al {formatDay(to)}. Las ventas confirmadas
            siguen sin facturar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Período">
          <PeriodButton active={todayActive} onClick={() => setRange(setFrom, setTo, today, today)}>
            Hoy
          </PeriodButton>
          <PeriodButton
            active={monthActive && !todayActive}
            onClick={() => setRange(setFrom, setTo, monthStart(today), today)}
          >
            Este mes
          </PeriodButton>
          <label className="text-xs font-semibold text-[#6B6578]">
            Desde
            <input
              type="date"
              className="mt-1 block rounded-lg border border-[#D6D0C8] bg-white px-2 py-1"
              value={from}
              max={to}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label className="text-xs font-semibold text-[#6B6578]">
            Hasta
            <input
              type="date"
              className="mt-1 block rounded-lg border border-[#D6D0C8] bg-white px-2 py-1"
              value={to}
              min={from}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
        </div>
      </div>
      {view === undefined ? <Notice>Cargando inicio…</Notice> : null}
      {view !== undefined && view.status !== "ok" ? <Notice>{loadMessage(view)}</Notice> : null}
      {view !== undefined && view.status === "ok" ? <Figures dashboard={view.data} /> : null}
    </div>
  );
}

function PeriodButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
        active ? "bg-white text-[#1B1726] shadow-sm" : "text-[#6B6578]"
      }`}
      onClick={onClick}
    >
      {children}
    </button>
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
  if (seller) {
    return <SellerFigures dashboard={dashboard} />;
  }
  return <WorkspaceFigures dashboard={dashboard} />;
}

function WorkspaceFigures({ dashboard }: { dashboard: OperationalDashboard }) {
  const reviews = dashboard.pendingReviewCount ?? 0;
  const drafts = dashboard.pendingProposalCount ?? 0;
  const checks = dashboard.checksInPortfolioAmountMinor !== "0";
  const pendingCount = reviews + drafts + (checks ? 1 : 0);
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          label="Ventas confirmadas"
          value={formatArsMinor(dashboard.sales.netAmountMinor)}
          detail="Neto del período"
        />
        <KpiCard
          label="Caja total"
          value={formatArsMinor(dashboard.cashIncludedAmountMinor ?? "0")}
          detail="Cuentas incluidas en la caja"
        />
        <KpiCard
          label="Por cobrar"
          value={formatArsMinor(dashboard.receivableOpenAmountMinor)}
          detail={`Al ${formatDay(dashboard.to)}.`}
        />
        <KpiCard
          label="Por pagar"
          value={formatArsMinor(dashboard.payableOpenAmountMinor ?? "0")}
          detail="Pendiente de pago"
        />
        <KpiCard
          label="IVA estimado"
          value={formatArsMinor(dashboard.estimatedVat?.netAmountMinor ?? "0")}
          badge="Estimado"
          detail="Débito − crédito fiscal del mes"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <Card label="Para hacer">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Para hacer</h2>
            {pendingCount === 0 ? null : (
              <Badge tone="info">{plural(pendingCount, "pendiente", "pendientes")}</Badge>
            )}
          </div>
          {pendingCount === 0 ? (
            <p className="text-sm text-[#6B6578]">No hay nada pendiente.</p>
          ) : null}
          {reviews > 0 ? (
            <Todo
              title={`${plural(reviews, "comprobante", "comprobantes")} por revisar`}
              detail="Pendientes de vincular, descartar o convertir."
              href="/comprobantes?tab=revisar"
              action="Revisar"
            />
          ) : null}
          {drafts > 0 ? (
            <Todo
              title={plural(drafts, "borrador de venta", "borradores de venta")}
              detail="Cargados por vendedores. Esperan confirmación."
              href="/ventas?tab=borradores"
              action="Confirmar"
            />
          ) : null}
          {checks ? (
            <Todo
              title="Cheques en cartera por depositar"
              detail={`${formatArsMinor(dashboard.checksInPortfolioAmountMinor)}. Todavía sin acreditar.`}
              href="/tesoreria?tab=cheques"
              action="Depositar"
            />
          ) : null}
        </Card>
        <div className="grid gap-4">
          {dashboard.cashAccounts !== undefined &&
          dashboard.cashIncludedAmountMinor !== undefined ? (
            <Card label="Caja por cuenta">
              <h2 className="font-semibold">Caja por cuenta</h2>
              <p className="mt-1 text-sm text-[#6B6578]">
                Saldo al {formatDay(dashboard.to)}. El total suma solo las cuentas incluidas en la
                caja.
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr>
                      <Th className="pl-0">Cuenta</Th>
                      <Th>Tipo</Th>
                      <Th>En la caja</Th>
                      <Th numeric className="pr-0">
                        Saldo
                      </Th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.cashAccounts.map((account) => (
                      <tr key={account.accountId}>
                        <Td className="pl-0">{account.name}</Td>
                        <Td>{account.kind === "bank" ? "Banco" : "Efectivo"}</Td>
                        <Td>{account.includedInCash ? "Sí" : "No"}</Td>
                        <Td numeric className="pr-0">
                          {formatArsMinor(account.balanceMinor)}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-sm">
                Total {formatArsMinor(dashboard.cashIncludedAmountMinor)}.{" "}
                <a className="font-semibold text-[#5B44DA]" href="/tesoreria">
                  Ver Tesorería
                </a>
              </p>
            </Card>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {dashboard.partnerWithdrawalsAmountMinor !== undefined &&
            dashboard.partnerWithdrawalsUsdAmountMinor !== undefined &&
            dashboard.partnerWithdrawalsMissingQuoteCount !== undefined ? (
              <Card label="Retiros de socios">
                <h2 className="text-sm text-[#6B6578]">Retiros de socios</h2>
                <p className="amount mt-1 text-xl font-semibold">
                  {formatArsMinor(dashboard.partnerWithdrawalsAmountMinor)}
                </p>
                <p className="mt-1 text-sm text-[#6B6578]">
                  {formatUsdMinor(dashboard.partnerWithdrawalsUsdAmountMinor)}.
                  {dashboard.partnerWithdrawalsMissingQuoteCount > 0
                    ? ` ${dashboard.partnerWithdrawalsMissingQuoteCount} sin cotización.`
                    : ""}
                </p>
              </Card>
            ) : null}
            <Card label="Comisiones">
              <h2 className="text-sm text-[#6B6578]">Comisiones</h2>
              <p className="mt-1 text-sm">
                Devengadas {formatArsMinor(dashboard.commissions.accruedAmountMinor)}. Pagadas{" "}
                {formatArsMinor(dashboard.commissions.paidAmountMinor)}. Pendientes{" "}
                {formatArsMinor(dashboard.commissions.pendingAmountMinor)}.
              </p>
              <a
                className="mt-2 inline-block text-sm font-semibold text-[#5B44DA]"
                href="/comisiones"
              >
                Ver comisiones
              </a>
            </Card>
          </div>
        </div>
      </div>
      {dashboard.estimatedVat !== undefined ? (
        <Card label="IVA estimado">
          <h2 className="font-semibold">IVA estimado</h2>
          <p className="mt-1 text-sm text-[#6B6578]">
            No es una obligación fiscal confirmada. El débito es el IVA de ventas todavía sin
            facturar.
          </p>
          <Line label="Débito potencial" amount={dashboard.estimatedVat.debitAmountMinor} />
          <Line label="Crédito de facturas A" amount={dashboard.estimatedVat.creditAmountMinor} />
          <Line label="Estimado" amount={dashboard.estimatedVat.netAmountMinor} />
        </Card>
      ) : null}
    </div>
  );
}

function SellerFigures({ dashboard }: { dashboard: OperationalDashboard }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <p className="text-sm text-[#6B6578] md:col-span-2">
        Ves tus ventas, los cobros imputados a esas ventas y tus comisiones.
      </p>
      <KpiCard
        label="Ventas confirmadas"
        value={formatArsMinor(dashboard.sales.totalAmountMinor)}
        detail="Total con IVA"
      />
      <KpiCard
        label="Cobrado"
        value={formatArsMinor(dashboard.collectedAmountMinor)}
        detail="Incluye retenciones"
      />
      <KpiCard label="Por cobrar" value={formatArsMinor(dashboard.receivableOpenAmountMinor)} />
      <Card label="Comisiones">
        <h2 className="text-sm text-[#6B6578]">Comisiones</h2>
        <p className="mt-1 text-sm">
          Devengadas {formatArsMinor(dashboard.commissions.accruedAmountMinor)}. Pagadas{" "}
          {formatArsMinor(dashboard.commissions.paidAmountMinor)}. Pendientes{" "}
          {formatArsMinor(dashboard.commissions.pendingAmountMinor)}.
        </p>
        <a className="mt-2 inline-block text-sm font-semibold text-[#5B44DA]" href="/comisiones">
          Ver comisiones
        </a>
      </Card>
    </div>
  );
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function Todo({
  title,
  detail,
  href,
  action,
}: {
  title: string;
  detail: string;
  href: string;
  action: string;
}) {
  return (
    <div className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-[#F8F5EF] px-3 py-3">
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-sm text-[#6B6578]">{detail}</p>
      </div>
      <a
        href={href}
        className="shrink-0 rounded-lg border border-[#D6D0C8] bg-white px-3 py-1.5 text-sm font-semibold"
      >
        {action}
      </a>
    </div>
  );
}

function Line({ label, amount }: { label: string; amount: string }) {
  return (
    <p className="mt-1 flex justify-between gap-3 text-sm">
      <span>{label}</span>
      <span className="amount">{formatArsMinor(amount)}</span>
    </p>
  );
}
