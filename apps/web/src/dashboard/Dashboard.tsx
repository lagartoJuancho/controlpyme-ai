import {
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  FileText,
  HandCoins,
  Landmark,
  Percent,
  ScrollText,
  ShoppingBag,
  Users,
  Vault,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { loadMessage } from "../catalog/messages.js";
import {
  Badge,
  CountPill,
  FilterInput,
  KpiCard,
  Notice,
  SectionCard,
  SegmentedControl,
} from "../components/ui/index.js";
import { ChecksReceivableBox } from "../checks/ChecksReceivableBox.js";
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
  const period = todayActive ? "today" : monthActive ? "month" : "";

  return (
    <div>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="mb-1.5 text-micro text-ink-3 uppercase">{longDate(today)}</p>
          <h1 className="text-display font-semibold text-ink">Buenos días</h1>
          <p className="mt-1.5 max-w-2xl text-body text-ink-3">
            Situación de la empresa del {formatDay(from)} al {formatDay(to)}. Las ventas confirmadas
            siguen sin facturar.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <SegmentedControl
            aria-label="Período"
            size="sm"
            value={period}
            options={[
              { value: "today", label: "Hoy" },
              { value: "month", label: "Este mes" },
            ]}
            onChange={(next) => {
              if (next === "today") {
                setFrom(today);
                setTo(today);
              } else {
                setFrom(monthStart(today));
                setTo(today);
              }
            }}
          />
          <FilterInput
            label="Desde"
            type="date"
            className="w-36"
            value={from}
            max={to}
            onChange={(event) => setFrom(event.target.value)}
          />
          <FilterInput
            label="Hasta"
            type="date"
            className="w-36"
            value={to}
            min={from}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
      </header>
      {view === undefined ? <Notice>Cargando inicio…</Notice> : null}
      {view !== undefined && view.status !== "ok" ? <Notice>{loadMessage(view)}</Notice> : null}
      {view !== undefined && view.status === "ok" ? <Figures dashboard={view.data} /> : null}
    </div>
  );
}

function Figures({ dashboard }: { dashboard: OperationalDashboard }) {
  if (dashboard.scope === "seller") {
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
    <div className="grid gap-5">
      <div className="grid gap-4 lg:grid-cols-12">
        <KpiCard
          variant="hero"
          className="lg:col-span-5"
          label="Caja total"
          icon={Vault}
          value={formatArsMinor(dashboard.cashIncludedAmountMinor ?? "0")}
          detail={`Cuentas incluidas en la caja, al ${formatDay(dashboard.to)}.`}
          footer={
            <a
              href="/tesoreria"
              className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-white/90 hover:text-white"
            >
              Ver tesorería
              <ArrowRight size={14} aria-hidden="true" />
            </a>
          }
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
          <KpiCard
            label="Ventas del período"
            icon={ShoppingBag}
            tone="positive"
            value={formatArsMinor(dashboard.sales.netAmountMinor)}
            detail="Neto confirmado, sin IVA"
          />
          <KpiCard
            label="Por cobrar"
            icon={HandCoins}
            tone="pending"
            value={formatArsMinor(dashboard.receivableOpenAmountMinor)}
            detail={`Saldo de clientes al ${formatDay(dashboard.to)}`}
          />
          <KpiCard
            label="IVA estimado"
            icon={Landmark}
            badge="Estimado"
            value={formatArsMinor(dashboard.estimatedVat?.netAmountMinor ?? "0")}
            detail="Débito − crédito fiscal del período"
          />
          <KpiCard
            label="Comisiones pendientes"
            icon={Percent}
            tone="accent"
            value={formatArsMinor(dashboard.commissions.pendingAmountMinor)}
            detail={`Devengadas ${formatArsMinor(dashboard.commissions.accruedAmountMinor)} · pagadas ${formatArsMinor(dashboard.commissions.paidAmountMinor)}`}
            footer={
              <a href="/comisiones" className="link inline-flex items-center gap-1 text-body-sm">
                Ver comisiones
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            }
          />
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <SectionCard
          label="Para hacer"
          className="lg:col-span-7"
          title="Para hacer"
          description="Lo que espera una decisión tuya hoy."
          actions={
            pendingCount === 0 ? undefined : (
              <Badge tone="info">{plural(pendingCount, "pendiente", "pendientes")}</Badge>
            )
          }
        >
          {pendingCount === 0 ? (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-line-strong bg-surface-sunken px-4 py-5 text-body-sm text-ink-3">
              <CheckCheck size={18} aria-hidden="true" className="text-positive" />
              No hay nada pendiente.
            </div>
          ) : (
            <ul className="grid gap-2">
              {reviews > 0 ? (
                <Todo
                  icon={FileText}
                  count={reviews}
                  title={`${plural(reviews, "comprobante", "comprobantes")} por revisar`}
                  detail="Pendientes de vincular, descartar o convertir."
                  href="/comprobantes?tab=revisar"
                  action="Revisar"
                />
              ) : null}
              {drafts > 0 ? (
                <Todo
                  icon={ShoppingBag}
                  count={drafts}
                  title={plural(drafts, "borrador de venta", "borradores de venta")}
                  detail="Cargados por vendedores. Esperan confirmación."
                  href="/ventas?tab=borradores"
                  action="Confirmar"
                />
              ) : null}
              {checks ? (
                <Todo
                  icon={ScrollText}
                  title="Cheques en cartera por depositar"
                  detail={`${formatArsMinor(dashboard.checksInPortfolioAmountMinor)}. Todavía sin acreditar.`}
                  href="/tesoreria?tab=cheques"
                  action="Depositar"
                />
              ) : null}
            </ul>
          )}
        </SectionCard>

        {dashboard.cashAccounts !== undefined && dashboard.cashIncludedAmountMinor !== undefined ? (
          <SectionCard
            label="Caja por cuenta"
            className="lg:col-span-5"
            title="Caja por cuenta"
            description={`Saldo al ${formatDay(dashboard.to)}. El total suma solo banco y efectivo. Los cheques en cartera no entran.`}
            bodyClassName="px-0 pb-0"
            footer={
              <div className="flex items-center justify-between gap-3">
                <span className="text-micro text-ink-3 uppercase">Total en caja</span>
                <span className="amount font-semibold text-ink">
                  {formatArsMinor(dashboard.cashIncludedAmountMinor)}
                </span>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-body-sm tabular-nums">
                <thead>
                  <tr className="text-micro text-ink-3 uppercase">
                    <th scope="col" className="py-2 pl-5 text-left font-semibold">
                      Cuenta
                    </th>
                    <th scope="col" className="py-2 text-left font-semibold">
                      Tipo
                    </th>
                    <th scope="col" className="py-2 text-left font-semibold">
                      En la caja
                    </th>
                    <th scope="col" className="py-2 pr-5 text-right font-semibold">
                      Saldo
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.cashAccounts.map((account) => (
                    <tr key={account.accountId} className="border-t border-line-soft">
                      <td className="py-2.5 pl-5 font-medium text-ink">{account.name}</td>
                      <td className="py-2.5 text-ink-2">
                        {account.kind === "bank" ? "Banco" : "Efectivo"}
                      </td>
                      <td className="py-2.5">
                        <Badge tone={account.includedInCash ? "success" : "neutral"} dot={false}>
                          {account.includedInCash ? "Sí" : "No"}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-5 text-right font-semibold whitespace-nowrap text-ink">
                        {formatArsMinor(account.balanceMinor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line-soft px-5 py-4">
              <ChecksReceivableBox amountMinor={dashboard.checksInPortfolioAmountMinor} />
            </div>
          </SectionCard>
        ) : null}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <SectionCard
          label="Movimiento del período"
          title="Movimiento del período"
          description="Lo que entró, lo que falta pagar y lo retenido."
        >
          <dl className="grid gap-0.5">
            <Line label="Cobrado" amount={dashboard.collectedAmountMinor} tone="positive" />
            {dashboard.economicExpenseAmountMinor === undefined ? null : (
              <Line label="Gastos" amount={dashboard.economicExpenseAmountMinor} />
            )}
            {dashboard.paidAmountMinor === undefined ? null : (
              <Line label="Pagado" amount={dashboard.paidAmountMinor} tone="negative" />
            )}
            {dashboard.payableOpenAmountMinor === undefined ? null : (
              <Line label="Por pagar" amount={dashboard.payableOpenAmountMinor} tone="pending" />
            )}
            <Line label="Retenciones sufridas" amount={dashboard.withholdingsAmountMinor} />
          </dl>
        </SectionCard>

        {dashboard.estimatedVat !== undefined ? (
          <SectionCard
            label="IVA estimado"
            title="IVA estimado"
            description="No es una obligación fiscal confirmada. El débito es el IVA de ventas todavía sin facturar."
            actions={
              <Badge tone="info" dot={false}>
                Estimado
              </Badge>
            }
          >
            <dl className="grid gap-0.5">
              <Line label="Débito potencial" amount={dashboard.estimatedVat.debitAmountMinor} />
              <Line
                label="Crédito de facturas A"
                amount={dashboard.estimatedVat.creditAmountMinor}
              />
              <Line label="Estimado" amount={dashboard.estimatedVat.netAmountMinor} total />
            </dl>
          </SectionCard>
        ) : null}

        {dashboard.partnerWithdrawalsAmountMinor !== undefined &&
        dashboard.partnerWithdrawalsUsdAmountMinor !== undefined &&
        dashboard.partnerWithdrawalsMissingQuoteCount !== undefined ? (
          <SectionCard
            label="Retiros de socios"
            title="Retiros de socios"
            description="No son gastos: salen de la caja hacia los socios."
          >
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-neutral-soft text-ink-2"
              >
                <Users size={16} />
              </span>
              <div className="min-w-0">
                <p className="amount text-figure font-semibold text-ink">
                  {formatArsMinor(dashboard.partnerWithdrawalsAmountMinor)}
                </p>
                <p className="amount mt-0.5 text-body-sm text-ink-3">
                  {formatUsdMinor(dashboard.partnerWithdrawalsUsdAmountMinor)} al dólar blue
                </p>
                {dashboard.partnerWithdrawalsMissingQuoteCount > 0 ? (
                  <p className="mt-2">
                    <Badge tone="warning">
                      {dashboard.partnerWithdrawalsMissingQuoteCount} sin cotización
                    </Badge>
                  </p>
                ) : null}
              </div>
            </div>
          </SectionCard>
        ) : null}
      </div>
    </div>
  );
}

function SellerFigures({ dashboard }: { dashboard: OperationalDashboard }) {
  return (
    <div className="grid gap-4">
      <p className="text-body-sm text-ink-3">
        Ves tus ventas, los cobros imputados a esas ventas y tus comisiones.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Ventas confirmadas"
          icon={ShoppingBag}
          tone="positive"
          value={formatArsMinor(dashboard.sales.totalAmountMinor)}
          detail="Total con IVA"
        />
        <KpiCard
          label="Cobrado"
          icon={CheckCheck}
          tone="positive"
          value={formatArsMinor(dashboard.collectedAmountMinor)}
          detail="Incluye retenciones"
        />
        <KpiCard
          label="Por cobrar"
          icon={HandCoins}
          tone="pending"
          value={formatArsMinor(dashboard.receivableOpenAmountMinor)}
        />
        <KpiCard
          label="Comisiones pendientes"
          icon={Percent}
          tone="accent"
          value={formatArsMinor(dashboard.commissions.pendingAmountMinor)}
          detail={`Devengadas ${formatArsMinor(dashboard.commissions.accruedAmountMinor)} · pagadas ${formatArsMinor(dashboard.commissions.paidAmountMinor)}`}
          footer={
            <a href="/comisiones" className="link inline-flex items-center gap-1 text-body-sm">
              Ver comisiones
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          }
        />
        <ChecksReceivableBox amountMinor={dashboard.checksInPortfolioAmountMinor} />
      </div>
    </div>
  );
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function longDate(day: string): string {
  const parsed = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return day;
  }
  const text = new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(parsed);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Todo({
  icon: Icon,
  count,
  title,
  detail,
  href,
  action,
}: {
  icon: LucideIcon;
  count?: number;
  title: string;
  detail: string;
  href: string;
  action: string;
}) {
  return (
    <li className="flex items-center gap-3 rounded-xl border border-line-soft bg-surface-sunken px-3.5 py-3 transition-colors hover:border-line">
      <span
        aria-hidden="true"
        className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink-2"
      >
        <Icon size={16} />
        {count === undefined ? null : (
          <span className="absolute -top-1.5 -right-1.5">
            <CountPill active>{count}</CountPill>
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold text-ink">{title}</p>
        <p className="text-body-sm text-ink-3">{detail}</p>
      </div>
      <a
        href={href}
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-line-strong bg-surface px-3 text-body-sm font-semibold text-ink shadow-xs transition-colors hover:border-accent hover:text-accent-ink"
      >
        {action}
      </a>
    </li>
  );
}

function Line({
  label,
  amount,
  tone,
  total = false,
}: {
  label: ReactNode;
  amount: string;
  tone?: "positive" | "pending" | "negative";
  total?: boolean;
}) {
  const color =
    tone === "positive"
      ? "text-positive"
      : tone === "pending"
        ? "text-pending"
        : tone === "negative"
          ? "text-negative"
          : "text-ink";
  return (
    <div
      className={`flex items-baseline justify-between gap-3 py-1.5 text-body-sm ${
        total ? "mt-1 border-t border-line pt-2.5 font-semibold" : ""
      }`}
    >
      <dt className={total ? "text-ink" : "text-ink-2"}>{label}</dt>
      <dd className={`amount whitespace-nowrap tabular-nums ${total ? "text-ink" : color}`}>
        {formatArsMinor(amount)}
      </dd>
    </div>
  );
}
