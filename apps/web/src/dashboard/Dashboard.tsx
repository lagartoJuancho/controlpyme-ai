import {
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  FileText,
  HandCoins,
  Percent,
  PiggyBank,
  ScrollText,
  ShoppingBag,
  TrendingUp,
  Users,
  Vault,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { loadMessage } from "../catalog/messages.js";
import {
  Badge,
  CountPill,
  FilterSelect,
  InfoTooltip,
  KpiCard,
  Notice,
  SectionCard,
} from "../components/ui/index.js";
import { ChecksReceivableBox } from "../checks/ChecksReceivableBox.js";
import { formatArsMinor, formatUsdMinor } from "../money/format-ars.js";
import {
  loadDashboard,
  loadMonthEndDashboard,
  type MonthEndDashboard,
  type OperationalDashboard,
} from "./load.js";
import { argentinaToday, formatDay, monthRange } from "./range.js";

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

type Loaded<T> = { status: "ok"; data: T } | { status: "unauthorized" | "forbidden" | "error" };

interface DashboardProps {
  load?: (from: string, to: string) => Promise<Loaded<OperationalDashboard>>;
  loadMonthEnd?: (year: number, month: number) => Promise<Loaded<MonthEndDashboard>>;
  today?: string;
}

export function Dashboard({
  load = loadDashboard,
  loadMonthEnd = loadMonthEndDashboard,
  today = argentinaToday(),
}: DashboardProps) {
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(currentMonth);
  const [view, setView] = useState<Loaded<OperationalDashboard> | undefined>();
  const [close, setClose] = useState<Loaded<MonthEndDashboard> | undefined>();
  const { from, to } = monthRange(year, month, today);

  useEffect(() => {
    let active = true;
    setView(undefined);
    setClose(undefined);
    void load(from, to).then((next) => {
      if (!active) {
        return;
      }
      setView(next);
      if (next.status === "ok" && next.data.scope === "workspace") {
        void loadMonthEnd(year, month).then((closing) => {
          if (active) {
            setClose(closing);
          }
        });
      }
    });
    return () => {
      active = false;
    };
  }, [load, loadMonthEnd, from, to, year, month]);

  const years = [currentYear - 2, currentYear - 1, currentYear];

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-1">
          <p className="text-caption text-ink-3">{longDate(today)}</p>
          <InfoTooltip
            text={`Cierre de ${MONTHS[month - 1] ?? ""} ${year}: del ${formatDay(from)} al ${formatDay(to)}.`}
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <FilterSelect
            label="Año"
            value={String(year)}
            className="w-28"
            searchable={false}
            onChange={(next) => {
              const nextYear = Number(next);
              setYear(nextYear);
              if (nextYear === currentYear && month > currentMonth) {
                setMonth(currentMonth);
              }
            }}
            options={years.map((item) => ({ value: String(item), label: String(item) }))}
          />
          <FilterSelect
            label="Mes"
            value={String(month)}
            className="w-40"
            searchable={false}
            onChange={(next) => setMonth(Number(next))}
            options={MONTHS.map((label, index) => ({
              value: String(index + 1),
              label,
              disabled: year === currentYear && index + 1 > currentMonth,
            }))}
          />
        </div>
      </header>
      {view === undefined ? <Notice>Cargando inicio…</Notice> : null}
      {view !== undefined && view.status !== "ok" ? <Notice>{loadMessage(view)}</Notice> : null}
      {view !== undefined && view.status === "ok" ? (
        view.data.scope === "seller" ? (
          <SellerFigures dashboard={view.data} />
        ) : (
          <WorkspaceFigures dashboard={view.data} close={close} />
        )
      ) : null}
    </div>
  );
}

const AVAILABLE_FORMULA =
  "Caja líquida (bancos y efectivo, sin cheques) − deuda con socios por gastos adelantados − gastos fijos esperados que faltan cargar − IVA estimado a pagar (si da a favor, no resta) − comisiones pendientes de pago.";
const PROFIT_FORMULA =
  "Ventas netas del mes (sin IVA; facturadas, pendientes de facturar y sin factura) − gastos fijos − gastos variables (incluye los pagados por socios) − comisiones devengadas del mes. Las ventas anuladas no cuentan.";
const VAT_FORMULA =
  "IVA de las ventas facturadas del mes − IVA de facturas A recibidas. Las ventas sin factura no generan IVA. Si da saldo a favor, no resta caja.";

function WorkspaceFigures({
  dashboard,
  close,
}: {
  dashboard: OperationalDashboard;
  close: Loaded<MonthEndDashboard> | undefined;
}) {
  const reviews = dashboard.pendingReviewCount ?? 0;
  const drafts = dashboard.pendingProposalCount ?? 0;
  const checks = dashboard.checksInPortfolioAmountMinor !== "0";
  const pendingCount = reviews + drafts + (checks ? 1 : 0);
  return (
    <div className="grid gap-5">
      {close === undefined ? <Notice>Cargando cierre del mes…</Notice> : null}
      {close !== undefined && close.status !== "ok" ? <Notice>{loadMessage(close)}</Notice> : null}
      {close !== undefined && close.status === "ok" ? (
        <MonthEndFigures close={close.data} receivable={dashboard.receivableOpenAmountMinor} />
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <SectionCard
          label="Para hacer"
          className="lg:col-span-7"
          title="Para hacer"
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
            title={
              <span className="inline-flex items-center gap-1">
                Caja por cuenta
                <InfoTooltip
                  text={`Saldo al ${formatDay(dashboard.to)}. El total suma solo banco y efectivo. Los cheques en cartera no entran.`}
                />
              </span>
            }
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
          </SectionCard>
        ) : null}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <SectionCard label="Movimiento del mes" title="Movimiento del mes">
          <dl className="grid gap-0.5">
            <Line label="Cobrado" amount={dashboard.collectedAmountMinor} tone="positive" />
            {dashboard.paidAmountMinor === undefined ? null : (
              <Line label="Pagado" amount={dashboard.paidAmountMinor} tone="negative" />
            )}
            {dashboard.payableOpenAmountMinor === undefined ? null : (
              <Line label="Por pagar" amount={dashboard.payableOpenAmountMinor} tone="pending" />
            )}
            <Line label="Retenciones sufridas" amount={dashboard.withholdingsAmountMinor} />
          </dl>
        </SectionCard>

        {dashboard.partnerWithdrawalsAmountMinor !== undefined &&
        dashboard.partnerWithdrawalsUsdAmountMinor !== undefined &&
        dashboard.partnerWithdrawalsMissingQuoteCount !== undefined ? (
          <SectionCard
            label="Retiros de socios"
            title={
              <span className="inline-flex items-center gap-1">
                Retiros de socios
                <InfoTooltip text="No son gastos: salen de la caja hacia los socios." />
              </span>
            }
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

function MonthEndFigures({ close, receivable }: { close: MonthEndDashboard; receivable: string }) {
  const profit = close.profitability;
  const available = close.availableForWithdrawals;
  const missing = close.missingFixedExpenses;
  const profitTone = profit.netProfitAmountMinor.startsWith("-") ? "negative" : "positive";
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-12">
        <KpiCard
          variant="hero"
          className="lg:col-span-5"
          label="Disponible para retirar"
          icon={PiggyBank}
          value={formatArsMinor(available.availableAmountMinor)}
          detail={
            <span className="inline-flex items-center gap-1">
              Al {formatDay(close.cutoff)}
              <InfoTooltip text={AVAILABLE_FORMULA} />
            </span>
          }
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
            label="Rentabilidad neta"
            icon={TrendingUp}
            tone={profitTone}
            value={formatArsMinor(profit.netProfitAmountMinor)}
            detail={`${MONTHS[close.month - 1] ?? ""} ${close.year} · sin IVA`}
          />
          <KpiCard
            label="Caja líquida"
            icon={Vault}
            value={formatArsMinor(available.liquidCashAmountMinor)}
            detail="Bancos y efectivo, sin cheques"
          />
          <KpiCard
            label="Por cobrar"
            icon={HandCoins}
            tone="pending"
            value={formatArsMinor(receivable)}
            detail={`Saldo de clientes al ${formatDay(close.cutoff)}`}
          />
          <KpiCard
            label="Cheques por cobrar"
            icon={ScrollText}
            tone="pending"
            value={formatArsMinor(close.checksReceivable.amountMinor)}
            detail={`${plural(close.checksReceivable.count, "cheque", "cheques")} · no suma a Caja líquida`}
            footer={
              <a
                href="/tesoreria?tab=cheques"
                className="link inline-flex items-center gap-1 text-body-sm"
              >
                Ver cheques
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            }
          />
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <SectionCard
          label="Rentabilidad del mes"
          title={
            <span className="inline-flex items-center gap-1">
              Rentabilidad del mes
              <InfoTooltip text={PROFIT_FORMULA} />
            </span>
          }
        >
          <dl className="grid gap-0.5">
            <Line label="Facturadas" amount={profit.sales.invoicedAmountMinor} />
            <Line label="Pendientes de facturar" amount={profit.sales.pendingInvoiceAmountMinor} />
            <Line label="Sin factura" amount={profit.sales.noInvoiceAmountMinor} />
            <Line label="Ventas del mes" amount={profit.sales.totalAmountMinor} subtotal />
            <Line label="− Gastos fijos" amount={profit.fixedExpensesAmountMinor} tone="negative" />
            <Line
              label={
                <span className="inline-flex items-center gap-1">
                  − Gastos variables
                  <InfoTooltip
                    text={`Incluye ${formatArsMinor(profit.partnerPaidExpensesAmountMinor)} pagados por socios.`}
                  />
                </span>
              }
              amount={profit.variableExpensesAmountMinor}
              tone="negative"
            />
            <Line label="− Comisiones" amount={profit.commissionsAmountMinor} tone="negative" />
            <Line label="= Rentabilidad neta" amount={profit.netProfitAmountMinor} total />
          </dl>
          {missing.count > 0 ? (
            <div
              role="status"
              className="mt-4 rounded-xl border border-line-soft bg-surface-sunken px-4 py-3"
            >
              <p className="flex items-center gap-2 text-body-sm font-semibold text-ink">
                <Badge tone="warning">
                  {plural(missing.count, "gasto fijo", "gastos fijos")} sin cargar
                </Badge>
              </p>
              <ul className="mt-2 grid gap-1 text-body-sm">
                {missing.items.map((item) => (
                  <li key={item.templateId} className="flex items-baseline justify-between gap-3">
                    <span className="text-ink-2">{item.name}</span>
                    <span className="amount whitespace-nowrap text-ink-3 tabular-nums">
                      {item.expectedAmountMinor === null
                        ? "Sin monto estimado"
                        : formatArsMinor(item.expectedAmountMinor)}
                    </span>
                  </li>
                ))}
              </ul>
              <a href="/gastos?tab=fijos" className="link mt-2 inline-flex text-body-sm">
                Cargar gastos fijos
              </a>
            </div>
          ) : null}
        </SectionCard>

        <SectionCard
          label="Disponible para retiros"
          title={
            <span className="inline-flex items-center gap-1">
              Disponible para retiros
              <InfoTooltip text={AVAILABLE_FORMULA} />
            </span>
          }
        >
          <dl className="grid gap-0.5">
            <Line label="Caja líquida" amount={available.liquidCashAmountMinor} />
            <Line
              label="− Deuda con socios"
              amount={available.partnerDebtAmountMinor}
              tone="negative"
            />
            <Line
              label={
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  − Gastos fijos pendientes
                  {available.pendingFixedWithoutAmountCount > 0 ? (
                    <Badge tone="warning" dot={false}>
                      + {available.pendingFixedWithoutAmountCount} sin monto estimado
                    </Badge>
                  ) : null}
                </span>
              }
              amount={available.pendingFixedExpensesAmountMinor}
              tone="negative"
            />
            <Line
              label={
                <span className="inline-flex items-center gap-1">
                  − IVA estimado a pagar
                  <InfoTooltip
                    text={`${VAT_FORMULA} Débito ${formatArsMinor(available.estimatedVat.debitAmountMinor)} − crédito ${formatArsMinor(available.estimatedVat.creditAmountMinor)}.`}
                  />
                </span>
              }
              amount={available.estimatedVat.payableAmountMinor}
              tone="negative"
            />
            <Line
              label="− Comisiones pendientes"
              amount={available.pendingCommissionsAmountMinor}
              tone="negative"
            />
            <Line label="= Disponible para retirar" amount={available.availableAmountMinor} total />
          </dl>
          <p className="mt-3 flex items-center gap-2 text-body-sm text-ink-3">
            <Wallet size={14} aria-hidden="true" />
            Cheques por cobrar aparte: {formatArsMinor(close.checksReceivable.amountMinor)}
          </p>
        </SectionCard>
      </div>
    </>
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
  subtotal = false,
}: {
  label: ReactNode;
  amount: string;
  tone?: "positive" | "pending" | "negative";
  total?: boolean;
  subtotal?: boolean;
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
        total
          ? "mt-1 border-t border-line pt-2.5 font-semibold"
          : subtotal
            ? "mb-1 border-b border-line-soft pb-2 font-semibold"
            : ""
      }`}
    >
      <dt className={total ? "text-ink" : "text-ink-2"}>{label}</dt>
      <dd className={`amount whitespace-nowrap tabular-nums ${total ? "text-ink" : color}`}>
        {formatArsMinor(amount)}
      </dd>
    </div>
  );
}
