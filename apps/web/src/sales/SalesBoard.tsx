import {
  AlertTriangle,
  ArrowLeftRight,
  Ban,
  Banknote,
  FileText,
  HandCoins,
  Lock,
  Pencil,
  Plus,
  Repeat2,
  ScrollText,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Badge,
  Breakdown,
  Button,
  Callout,
  CurrencyField,
  DateInput,
  Drawer,
  EmptyState,
  FilterBar,
  FilterSelect,
  FormFooter,
  FormGrid,
  FormSection,
  IconButton,
  InfoTooltip,
  MoneyInput,
  Notice,
  PageActions,
  RowActions,
  SegmentedControl,
  Select,
  StatusIcon,
  Table,
  Tabs,
  Td,
  TextInput,
  Th,
  Truncate,
} from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogAccount, CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import { loadChecks } from "../checks/load.js";
import type { ReceivedCheckRow } from "../checks/types.js";
import { argentinaToday, formatDay } from "../dashboard/range.js";
import { formatArsMinor } from "../money/format-ars.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import { CollectionsView } from "./CollectionsView.js";
import { informalSaleBreakdown, saleBreakdown } from "./vat.js";
import {
  confirmSale,
  confirmSaleProposal,
  correctSale,
  correctSaleProposal,
  loadSaleAccounts,
  loadSaleCustomers,
  loadSaleProposals,
  loadSales,
  loadSaleSellers,
  loadSalesSession,
  recordCollection,
  registerSaleInvoice,
  rejectSaleProposal,
  submitSaleProposal,
  voidSale,
  type SalesCommandResult,
  type SalesOutcome,
  type SalesPeriod,
} from "./load.js";
import { ProposalPanel } from "./ProposalPanel.js";
import type {
  BillingStatus,
  CollectionInput,
  ConfirmedSaleRow,
  InvoiceInput,
  InvoiceRegistrationInput,
  InvoiceType,
  WithholdingKind,
  ProposalCorrectionInput,
  ProposalInput,
  ProposalResolutionInput,
  SaleInput,
  SaleProposalRow,
  SalesSession,
} from "./types.js";

const STATE_LABEL = {
  pending: "Pendiente",
  partial: "Parcial",
  collected: "Cobrada",
  voided: "Anulada",
} as const;

const STATE_TONE = {
  pending: "warning",
  partial: "info",
  collected: "success",
  voided: "danger",
} as const;

const BILLING_LABEL = {
  pending_invoice: "Pendiente de factura",
  invoiced: "Facturada",
  no_invoice: "Sin factura",
} as const;

const BILLING_TONE = {
  pending_invoice: "warning",
  invoiced: "success",
  no_invoice: "neutral",
} as const;

const BILLING_HELP =
  "Sin factura: no se pide factura y no suma IVA estimado, así que el total es el neto. Igual entra en las ventas totales, se cobra normalmente y genera comisión sobre el neto.";

const BILLING_FILTER_OPTIONS = [
  { value: "all", label: "Toda la facturación" },
  { value: "pending_invoice", label: BILLING_LABEL.pending_invoice },
  { value: "invoiced", label: BILLING_LABEL.invoiced },
  { value: "no_invoice", label: BILLING_LABEL.no_invoice },
];

const COLLECTION_FILTER_OPTIONS = [
  { value: "all", label: "Todo el cobro" },
  { value: "pending", label: "Pendiente" },
  { value: "partial", label: "Parcial" },
  { value: "collected", label: "Cobrada" },
  { value: "voided", label: "Anulada" },
];

const BILLING_OPTIONS: { value: BillingStatus; label: string }[] = [
  { value: "pending_invoice", label: "Pendiente" },
  { value: "invoiced", label: "Facturada" },
  { value: "no_invoice", label: "Sin factura" },
];

const INVOICE_TYPE_OPTIONS: { value: InvoiceType; label: string }[] = [
  { value: "A", label: "A" },
  { value: "B", label: "B" },
  { value: "C", label: "C" },
];

const MEDIUM_OPTIONS = [
  { value: "transfer", label: "Transferencia", icon: ArrowLeftRight },
  { value: "cash", label: "Efectivo", icon: Banknote },
  { value: "check", label: "Cheque", icon: ScrollText },
  { value: "canje", label: "Canje", icon: Repeat2 },
] as const;

const ACCOUNT_KIND_LABEL = { bank: "Banco", cash: "Efectivo", canje: "Canje" } as const;

const WITHHOLDING_OPTIONS = [
  { value: "", label: "Sin tipo" },
  { value: "iibb", label: "IIBB" },
  { value: "ganancias", label: "Ganancias" },
  { value: "suss", label: "SUSS" },
  { value: "iva", label: "IVA" },
  { value: "otra", label: "Otra" },
];

const LOCKED_REASON = "No se puede editar ni anular porque ya tiene cobros o cheques";

const loadAllChecks = () => loadChecks("");

interface SalesBoardProps {
  loadSales?: (period?: SalesPeriod) => Promise<LoadResult<ConfirmedSaleRow[]>>;
  loadProposals?: () => Promise<LoadResult<SaleProposalRow[]>>;
  loadCustomers?: () => Promise<LoadResult<CatalogParty[]>>;
  loadSellers?: () => Promise<LoadResult<CatalogSeller[]>>;
  loadAccounts?: () => Promise<LoadResult<CatalogAccount[]>>;
  loadChecks?: () => Promise<LoadResult<ReceivedCheckRow[]>>;
  session?: () => Promise<SalesSession>;
  confirmSale?: typeof confirmSale;
  correctSale?: typeof correctSale;
  voidSale?: typeof voidSale;
  recordCollection?: typeof recordCollection;
  registerInvoice?: typeof registerSaleInvoice;
  submitProposal?: (csrfToken: string, input: ProposalInput) => Promise<SalesOutcome>;
  correctProposal?: (csrfToken: string, input: ProposalCorrectionInput) => Promise<SalesOutcome>;
  confirmProposal?: (csrfToken: string, input: ProposalResolutionInput) => Promise<SalesOutcome>;
  rejectProposal?: (csrfToken: string, input: ProposalResolutionInput) => Promise<SalesOutcome>;
  layout?: "inline" | "drawers";
  initialTab?: string | null;
  initialDrawer?: string | null;
}

export function SalesBoard({
  loadSales: readSales = loadSales,
  loadProposals: readProposals = loadSaleProposals,
  loadCustomers: readCustomers = loadSaleCustomers,
  loadSellers: readSellers = loadSaleSellers,
  loadAccounts: readAccounts = loadSaleAccounts,
  loadChecks: readChecks = loadAllChecks,
  session = loadSalesSession,
  confirmSale: saveSale = confirmSale,
  correctSale: saveCorrectionSale = correctSale,
  voidSale: saveVoid = voidSale,
  recordCollection: saveCollection = recordCollection,
  registerInvoice: saveInvoice = registerSaleInvoice,
  submitProposal: saveProposal = submitSaleProposal,
  correctProposal: saveCorrection = correctSaleProposal,
  confirmProposal: saveConfirmation = confirmSaleProposal,
  rejectProposal: saveRejection = rejectSaleProposal,
  layout = "inline",
  initialTab = null,
  initialDrawer = null,
}: SalesBoardProps) {
  const [sales, setSales] = useState<LoadResult<ConfirmedSaleRow[]> | undefined>();
  const [proposals, setProposals] = useState<LoadResult<SaleProposalRow[]> | undefined>();
  const [customers, setCustomers] = useState<LoadResult<CatalogParty[]> | undefined>();
  const [sellers, setSellers] = useState<LoadResult<CatalogSeller[]> | undefined>();
  const [accounts, setAccounts] = useState<LoadResult<CatalogAccount[]> | undefined>();
  const [write, setWrite] = useState<SalesSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);
  const current = argentinaToday();
  const [year, setYear] = useState(current.slice(0, 4));
  const [month, setMonth] = useState(String(Number(current.slice(5, 7))));
  const toast = useToast();
  const period = useMemo(() => ({ year, month }), [year, month]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      readSales(period),
      readProposals(),
      readCustomers(),
      readSellers(),
      readAccounts(),
    ]).then(([nextSales, nextProposals, nextCustomers, nextSellers, nextAccounts]) => {
      if (!active) {
        return;
      }
      setSales(nextSales);
      setProposals(nextProposals);
      setCustomers(nextCustomers);
      setSellers(nextSellers);
      setAccounts(nextAccounts);
    });
    return () => {
      active = false;
    };
  }, [readSales, readProposals, readCustomers, readSellers, readAccounts, version, year, month]);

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
  const openSales =
    sales?.status === "ok"
      ? sales.data.filter((sale) => openMinor(sale.receivableOpenAmountMinor))
      : [];
  const [tab, setTab] = useState(
    initialTab === "borradores" || initialTab === "cobros" ? initialTab : "confirmadas",
  );
  const [drawer, setDrawer] = useState<"venta" | "cobro" | "editar" | "anular" | "factura" | null>(
    initialDrawer === "venta" || initialDrawer === "cobro" ? initialDrawer : null,
  );
  const [collectSaleId, setCollectSaleId] = useState("");
  const [editing, setEditing] = useState<ConfirmedSaleRow | null>(null);
  const [voiding, setVoiding] = useState<ConfirmedSaleRow | null>(null);
  const [invoicing, setInvoicing] = useState<ConfirmedSaleRow | null>(null);
  const [billingFilter, setBillingFilter] = useState("all");
  const [collectionFilter, setCollectionFilter] = useState("all");

  if (layout === "drawers") {
    const canPropose = ready?.role === "ADMIN" || ready?.role === "SELLER";
    const canConfirm = ready?.role === "ADMIN";
    const activeCustomers =
      customers?.status === "ok" ? customers.data.filter((party) => party.status === "active") : [];
    const activeSellers =
      sellers?.status === "ok" ? sellers.data.filter((party) => party.status === "active") : [];
    const draftCount = proposals?.status === "ok" ? proposals.data.length : undefined;
    const filteredSales =
      sales?.status === "ok"
        ? {
            status: "ok" as const,
            data: sales.data.filter(
              (sale) =>
                (billingFilter === "all" || sale.billingStatus === billingFilter) &&
                (collectionFilter === "all" || sale.collectionState === collectionFilter),
            ),
          }
        : sales;
    const filtersActive = billingFilter !== "all" || collectionFilter !== "all";
    const savedInDrawer = (message: string) => {
      setVersion((current) => current + 1);
      setDrawer(null);
      toast(message);
    };
    return (
      <div>
        {canConfirm || canPropose ? (
          <PageActions>
            <Button icon={Plus} onClick={() => setDrawer("venta")}>
              Nueva venta
            </Button>
          </PageActions>
        ) : null}
        <Tabs
          label="Ventas"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "confirmadas", label: "Confirmadas" },
            {
              id: "borradores",
              label: "Borradores",
              ...(draftCount === undefined ? {} : { count: draftCount }),
            },
            { id: "cobros", label: "Cobros" },
          ]}
        />
        <div className="mt-5">
          {tab === "confirmadas" ? (
            <div className="grid gap-4">
              <PeriodFilter year={year} month={month} onYear={setYear} onMonth={setMonth} />
              <FilterBar>
                <FilterSelect
                  label="Facturación"
                  value={billingFilter}
                  className="w-56"
                  onChange={setBillingFilter}
                  options={BILLING_FILTER_OPTIONS}
                />
                <FilterSelect
                  label="Cobro"
                  value={collectionFilter}
                  className="w-48"
                  onChange={setCollectionFilter}
                  options={COLLECTION_FILTER_OPTIONS}
                />
              </FilterBar>
              <SaleTable
                sales={filteredSales}
                filtered={filtersActive}
                customers={customers?.status === "ok" ? customers.data : []}
                sellers={sellers?.status === "ok" ? sellers.data : []}
                canCollect={
                  ready?.role === "ADMIN" || ready?.role === "OPERATOR" || ready?.role === "SELLER"
                }
                canChange={ready?.role === "ADMIN"}
                canInvoice={ready?.role === "ADMIN" || ready?.role === "OPERATOR"}
                onInvoice={(sale) => {
                  setInvoicing(sale);
                  setDrawer("factura");
                }}
                onCollect={(sale) => {
                  setCollectSaleId(sale.saleId);
                  setDrawer("cobro");
                }}
                onEdit={(sale) => {
                  setEditing(sale);
                  setDrawer("editar");
                }}
                onVoid={(sale) => {
                  setVoiding(sale);
                  setDrawer("anular");
                }}
              />
            </div>
          ) : null}
          {tab === "borradores" &&
          canPropose &&
          ready !== undefined &&
          customers?.status === "ok" &&
          sellers?.status === "ok" ? (
            <ProposalPanel
              role={ready.role === "SELLER" ? "SELLER" : "ADMIN"}
              {...(ready.sellerPartyId === undefined ? {} : { sellerPartyId: ready.sellerPartyId })}
              proposals={proposals}
              customers={activeCustomers}
              sellers={activeSellers}
              submitProposal={(input) => saveProposal(ready.csrfToken, input)}
              correctProposal={(input) => saveCorrection(ready.csrfToken, input)}
              confirmProposal={(input) => saveConfirmation(ready.csrfToken, input)}
              rejectProposal={(input) => saveRejection(ready.csrfToken, input)}
              onSaved={() => setVersion((current) => current + 1)}
              hideCreateForm
            />
          ) : null}
          {tab === "cobros" ? (
            <div className="grid gap-4">
              <PeriodFilter year={year} month={month} onYear={setYear} onMonth={setMonth} />
              <CollectionsView
                sales={sales}
                customers={customers?.status === "ok" ? customers.data : []}
                loadChecks={readChecks}
                period={period}
              />
            </div>
          ) : null}
        </div>
        <Drawer
          open={drawer === "venta"}
          title="Nueva venta"
          description={
            canConfirm
              ? "Confirmar la venta abre la cuenta por cobrar. No mueve la caja ni emite factura."
              : "Queda como borrador hasta que un administrador la confirme."
          }
          onClose={() => setDrawer(null)}
        >
          {canConfirm && customers?.status === "ok" && sellers?.status === "ok" ? (
            <ConfirmSaleForm
              customers={activeCustomers}
              sellers={activeSellers}
              submit={(input) => saveSale(ready.csrfToken, input)}
              onSaved={savedInDrawer}
            />
          ) : null}
          {canPropose &&
          !canConfirm &&
          ready !== undefined &&
          customers?.status === "ok" &&
          sellers?.status === "ok" ? (
            <ProposalPanel
              role="SELLER"
              {...(ready.sellerPartyId === undefined ? {} : { sellerPartyId: ready.sellerPartyId })}
              proposals={proposals}
              customers={activeCustomers}
              sellers={activeSellers}
              submitProposal={(input) => saveProposal(ready.csrfToken, input)}
              correctProposal={(input) => saveCorrection(ready.csrfToken, input)}
              confirmProposal={(input) => saveConfirmation(ready.csrfToken, input)}
              rejectProposal={(input) => saveRejection(ready.csrfToken, input)}
              onSaved={() => setVersion((current) => current + 1)}
              onCreated={savedInDrawer}
              hideList
            />
          ) : null}
        </Drawer>
        <Drawer
          open={drawer === "cobro"}
          title="Registrar cobro"
          description="Aplicá lo que entró a una venta con saldo pendiente."
          onClose={() => setDrawer(null)}
        >
          {(ready?.role === "ADMIN" || ready?.role === "OPERATOR" || ready?.role === "SELLER") &&
          ready !== undefined ? (
            <CollectForm
              key={collectSaleId}
              initialSaleId={collectSaleId}
              sales={openSales}
              accounts={
                accounts?.status === "ok"
                  ? accounts.data.filter((account) => account.status === "active")
                  : []
              }
              customers={customers?.status === "ok" ? customers.data : []}
              sellerOnly={ready.role === "SELLER"}
              submit={(input) => saveCollection(ready.csrfToken, input)}
              onSaved={savedInDrawer}
            />
          ) : null}
        </Drawer>
        <Drawer
          open={drawer === "editar"}
          title="Editar venta"
          description={editing === null ? undefined : editing.description}
          onClose={() => setDrawer(null)}
        >
          {ready?.role === "ADMIN" &&
          editing !== null &&
          customers?.status === "ok" &&
          sellers?.status === "ok" ? (
            <ConfirmSaleForm
              key={editing.saleId}
              customers={activeCustomers}
              sellers={activeSellers}
              sale={editing}
              submit={(input) => saveCorrectionSale(ready.csrfToken, input)}
              onSaved={savedInDrawer}
            />
          ) : null}
        </Drawer>
        <Drawer
          open={drawer === "factura"}
          title="Registrar factura"
          description="Cargá el comprobante que emitió la contadora. No cambia el cobro ni la caja."
          onClose={() => setDrawer(null)}
        >
          {(ready?.role === "ADMIN" || ready?.role === "OPERATOR") &&
          ready !== undefined &&
          invoicing !== null ? (
            <InvoiceForm
              key={invoicing.saleId}
              sale={invoicing}
              submit={(input) => saveInvoice(ready.csrfToken, input)}
              onSaved={savedInDrawer}
            />
          ) : null}
        </Drawer>
        <Drawer
          open={drawer === "anular"}
          title="Anular venta"
          description={voiding === null ? undefined : voiding.description}
          onClose={() => setDrawer(null)}
        >
          {ready?.role === "ADMIN" && voiding !== null ? (
            <VoidSaleForm
              key={voiding.saleId}
              sale={voiding}
              submit={(input) => saveVoid(ready.csrfToken, input)}
              onSaved={savedInDrawer}
            />
          ) : null}
        </Drawer>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {ready !== undefined &&
      (ready.role === "ADMIN" || ready.role === "SELLER") &&
      customers?.status === "ok" &&
      sellers?.status === "ok" ? (
        <ProposalPanel
          role={ready.role}
          {...(ready.sellerPartyId === undefined ? {} : { sellerPartyId: ready.sellerPartyId })}
          proposals={proposals}
          customers={customers.data.filter((party) => party.status === "active")}
          sellers={sellers.data.filter((party) => party.status === "active")}
          submitProposal={(input) => saveProposal(ready.csrfToken, input)}
          correctProposal={(input) => saveCorrection(ready.csrfToken, input)}
          confirmProposal={(input) => saveConfirmation(ready.csrfToken, input)}
          rejectProposal={(input) => saveRejection(ready.csrfToken, input)}
          onSaved={() => setVersion((current) => current + 1)}
        />
      ) : null}
      {ready?.role === "ADMIN" && customers?.status === "ok" && sellers?.status === "ok" ? (
        <ConfirmSaleForm
          customers={customers.data.filter((party) => party.status === "active")}
          sellers={sellers.data.filter((party) => party.status === "active")}
          submit={(input) => saveSale(ready.csrfToken, input)}
          onSaved={() => setVersion((current) => current + 1)}
        />
      ) : null}
      {ready !== undefined && (ready.role === "ADMIN" || ready.role === "SELLER") ? (
        <CollectForm
          sales={openSales}
          accounts={
            accounts?.status === "ok"
              ? accounts.data.filter((account) => account.status === "active")
              : []
          }
          customers={customers?.status === "ok" ? customers.data : []}
          sellerOnly={ready.role === "SELLER"}
          submit={(input) => saveCollection(ready.csrfToken, input)}
          onSaved={() => setVersion((current) => current + 1)}
        />
      ) : null}
      <SaleTable
        sales={sales}
        customers={customers?.status === "ok" ? customers.data : []}
        sellers={sellers?.status === "ok" ? sellers.data : []}
      />
      <p className="hint">
        Confirmar una venta no mueve la caja ni emite factura. Un borrador tampoco calcula IVA ni
        abre una cuenta por cobrar hasta que un administrador lo confirma.
      </p>
    </div>
  );
}

function ConfirmSaleForm({
  customers,
  sellers,
  submit,
  onSaved,
  sale,
}: {
  customers: CatalogParty[];
  sellers: CatalogSeller[];
  submit: (input: SaleInput) => Promise<SalesOutcome>;
  onSaved: (message: string) => void;
  sale?: ConfirmedSaleRow;
}) {
  const editing = sale !== undefined;
  const [customerPartyId, setCustomerPartyId] = useState(sale?.customerPartyId ?? "");
  const [sellerPartyId, setSellerPartyId] = useState(sale?.sellerPartyId ?? "");
  const [description, setDescription] = useState(sale?.description ?? "");
  const [saleDate, setSaleDate] = useState(sale?.saleDate ?? today);
  const [dueDate, setDueDate] = useState(sale?.dueDate ?? today);
  const [expectedCashDate, setExpectedCashDate] = useState(
    sale?.expectedCashDate ?? sale?.saleDate ?? today,
  );
  const [currency, setCurrency] = useState(sale?.currency ?? "ARS");
  const [net, setNet] = useState(sale === undefined ? "" : minorField(sale.netAmountMinor));
  const [billingStatus, setBillingStatus] = useState<BillingStatus>("pending_invoice");
  const [invoiceType, setInvoiceType] = useState<InvoiceType>("A");
  const [pointOfSale, setPointOfSale] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [cae, setCae] = useState("");
  const [command, setCommand] = useState(() =>
    sale === undefined ? newCommand() : { id: sale.saleId, idempotencyKey: crypto.randomUUID() },
  );
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const currentSignature = [
    customerPartyId,
    sellerPartyId,
    description,
    saleDate,
    dueDate,
    expectedCashDate,
    currency,
    net,
    billingStatus,
    invoiceType,
    pointOfSale,
    invoiceNumber,
    cae,
  ].join("\n");
  if (currentSignature !== signature) {
    setSignature(currentSignature);
    setCommand(
      sale === undefined ? newCommand() : { id: sale.saleId, idempotencyKey: crypto.randomUUID() },
    );
  }
  const netPreview = parseArsToMinor(net);
  const invoice =
    billingStatus === "invoiced"
      ? invoiceFromFields(invoiceType, pointOfSale, invoiceNumber, cae)
      : undefined;

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const netAmountMinor = parseArsToMinor(net);
        if (
          pending ||
          customerPartyId === "" ||
          sellerPartyId === "" ||
          description.trim() === "" ||
          netAmountMinor === undefined ||
          (billingStatus === "invoiced" && invoice === null)
        ) {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          saleId: command.id,
          idempotencyKey: command.idempotencyKey,
          customerPartyId,
          sellerPartyId,
          description: description.trim(),
          saleDate,
          dueDate,
          expectedCashDate,
          currency: currency.trim().toUpperCase(),
          netAmountMinor,
          // A correction keeps the billing status the sale already has, so only a new sale sends it.
          ...(editing
            ? {}
            : {
                billingStatus,
                ...(invoice === undefined || invoice === null ? {} : { invoice }),
              }),
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setCustomerPartyId("");
            setSellerPartyId("");
            setDescription("");
            setNet("");
            setPointOfSale("");
            setInvoiceNumber("");
            setCae("");
            setMessage(
              editing
                ? "Venta actualizada. Si la reenviás igual, no se duplica."
                : "Venta confirmada. Si la reenviás igual, no se duplica.",
            );
            onSaved(editing ? "Venta actualizada." : "Venta confirmada.");
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>{editing ? "Editar venta" : "Confirmar venta"}</legend>
        <FormSection title="Operación">
          <PartySelect
            label="Cliente"
            value={customerPartyId}
            parties={customers}
            onChange={setCustomerPartyId}
          />
          <PartySelect
            label="Vendedor"
            value={sellerPartyId}
            parties={sellers}
            onChange={setSellerPartyId}
          />
          <TextInput
            label="Descripción"
            value={description}
            placeholder="Qué se vendió"
            onChange={(event) => setDescription(event.target.value)}
          />
        </FormSection>
        <FormSection title="Fechas">
          <FormGrid>
            <DateInput
              label="Fecha"
              value={saleDate}
              onChange={(event) => setSaleDate(event.target.value)}
            />
            <DateInput
              label="Vencimiento"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </FormGrid>
          <DateInput
            label="Fecha estimada de cobro"
            value={expectedCashDate}
            onChange={(event) => setExpectedCashDate(event.target.value)}
          />
        </FormSection>
        {editing ? null : (
          <FormSection title="Facturación">
            <SegmentedControl
              label="Estado de factura"
              value={billingStatus}
              fullWidth
              onChange={(next) => setBillingStatus(billingStatusOf(next))}
              options={BILLING_OPTIONS}
              hint={
                <span className="inline-flex items-center gap-1.5">
                  Sin factura no suma IVA estimado.
                  <InfoTooltip text={BILLING_HELP} />
                </span>
              }
            />
            {billingStatus === "invoiced" ? (
              <>
                <SegmentedControl
                  label="Tipo de comprobante"
                  value={invoiceType}
                  fullWidth
                  onChange={(next) => setInvoiceType(invoiceTypeOf(next))}
                  options={INVOICE_TYPE_OPTIONS}
                />
                <FormGrid>
                  <TextInput
                    label="Punto de venta"
                    inputMode="numeric"
                    value={pointOfSale}
                    placeholder="0001"
                    onChange={(event) => setPointOfSale(event.target.value)}
                  />
                  <TextInput
                    label="Número"
                    inputMode="numeric"
                    value={invoiceNumber}
                    placeholder="00001234"
                    onChange={(event) => setInvoiceNumber(event.target.value)}
                  />
                </FormGrid>
                <TextInput
                  label="CAE"
                  inputMode="numeric"
                  value={cae}
                  hint="Opcional. Son 14 números."
                  onChange={(event) => setCae(event.target.value)}
                />
              </>
            ) : null}
          </FormSection>
        )}
        <FormSection title="Importe">
          <CurrencyField value={currency} onChange={setCurrency} />
          <MoneyInput
            label="Neto"
            currency={currency}
            value={net}
            placeholder="0,00"
            hint={
              editing
                ? "El IVA es 21 % y lo calcula el servidor. Solo se puede editar si todavía no tiene cobros ni cheques."
                : billingStatus === "no_invoice"
                  ? "Sin factura el IVA es 0 y el total es el neto. Confirmar no mueve la caja."
                  : "El IVA es 21 % y lo calcula el servidor. Confirmar no mueve la caja."
            }
            onChange={(event) => setNet(event.target.value)}
          />
        </FormSection>
        <FormFooter
          summary={
            netPreview === undefined ? null : (
              <Breakdown
                rows={
                  !editing && billingStatus === "no_invoice"
                    ? informalSaleBreakdown(netPreview)
                    : saleBreakdown(netPreview)
                }
              />
            )
          }
          message={message}
        >
          <Button type="submit" pending={pending}>
            {editing ? "Guardar cambios" : "Confirmar venta"}
          </Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}

function CollectForm({
  sales,
  accounts,
  customers,
  sellerOnly,
  submit,
  onSaved,
  initialSaleId = "",
}: {
  sales: ConfirmedSaleRow[];
  accounts: CatalogAccount[];
  customers: CatalogParty[];
  sellerOnly: boolean;
  submit: (input: CollectionInput) => Promise<SalesOutcome>;
  onSaved: (message: string) => void;
  initialSaleId?: string;
}) {
  const preset = sales.find((item) => item.saleId === initialSaleId);
  const [saleId, setSaleId] = useState(preset?.saleId ?? "");
  const [medium, setMedium] = useState<"transfer" | "cash" | "canje" | "check">("cash");
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState(
    preset === undefined ? "" : minorField(preset.receivableOpenAmountMinor),
  );
  const [applied, setApplied] = useState(
    preset === undefined ? "" : minorField(preset.receivableOpenAmountMinor),
  );
  const [withholding, setWithholding] = useState("");
  const [withholdingKind, setWithholdingKind] = useState<"" | WithholdingKind>("");
  const [checkNumber, setCheckNumber] = useState("");
  const [issuerBank, setIssuerBank] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [dueDate, setDueDate] = useState(today);
  const [collectionDate, setCollectionDate] = useState(today);
  const [currency, setCurrency] = useState("ARS");
  const [note, setNote] = useState("");
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const account = accounts.find((item) => item.accountId === accountId);
  const byCheck = medium === "check";
  const canje = medium === "canje" || (!byCheck && account?.kind === "canje");
  const visibleAccounts = accounts.filter((item) =>
    medium === "transfer"
      ? item.kind === "bank"
      : medium === "cash"
        ? item.kind === "cash"
        : medium === "canje"
          ? item.kind === "canje"
          : false,
  );
  const withholdingPreview = withholding.trim() === "" ? "0" : parseArsToMinor(withholding);
  const withheld = withholdingPreview === undefined ? null : BigInt(withholdingPreview);
  const canSplit = !sellerOnly && !canje && !byCheck && withheld === 0n;
  const currentSignature = [
    saleId,
    medium,
    accountId,
    amount,
    applied,
    withholding,
    withholdingKind,
    checkNumber,
    issuerBank,
    issueDate,
    dueDate,
    collectionDate,
    currency,
    note,
    canSplit,
  ].join("\n");
  if (currentSignature !== signature) {
    setSignature(currentSignature);
    setCommand(newCommand());
  }
  const sale = sales.find((item) => item.saleId === saleId);
  const customerName = customers.find(
    (party) => party.partyId === sale?.customerPartyId,
  )?.displayName;

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const amountMinor = parseArsToMinor(amount);
        const withholdingMinor = withholding.trim() === "" ? "0" : parseArsToMinor(withholding);
        if (
          pending ||
          sale === undefined ||
          amountMinor === undefined ||
          withholdingMinor === undefined ||
          (!byCheck && account === undefined) ||
          (canje && withholdingMinor !== "0") ||
          (withholdingMinor !== "0" && withholdingKind === "") ||
          (byCheck &&
            (checkNumber.trim() === "" ||
              issuerBank.trim() === "" ||
              dueDate === "" ||
              (issueDate !== "" && issueDate > dueDate)))
        ) {
          setMessage("Revisá los datos.");
          return;
        }
        const capacity = (BigInt(amountMinor) + BigInt(withholdingMinor)).toString();
        const appliedMinor =
          canSplit && applied.trim() !== "" ? parseArsToMinor(applied) : capacity;
        if (
          appliedMinor === undefined ||
          BigInt(appliedMinor) > BigInt(capacity) ||
          ((!canSplit || byCheck || withholdingMinor !== "0") && appliedMinor !== capacity)
        ) {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        const input: CollectionInput = {
          collectionId: command.id,
          idempotencyKey: command.idempotencyKey,
          customerPartyId: sale.customerPartyId,
          amountMinor,
          collectionDate,
          currency: currency.trim().toUpperCase(),
          allocations: [{ saleId: sale.saleId, amountMinor: appliedMinor }],
        };
        if (!byCheck && account !== undefined) {
          input.financialAccountId = account.accountId;
        }
        if (withholdingMinor !== "0" && withholdingKind !== "") {
          input.withholdingAmountMinor = withholdingMinor;
          input.withholdingKind = withholdingKind;
        }
        if (byCheck) {
          input.check = {
            checkNumber: checkNumber.trim(),
            issuerBank: issuerBank.trim(),
            dueDate,
            ...(issueDate === "" ? {} : { issueDate }),
          };
        }
        if (note.trim() !== "") {
          input.note = note.trim();
        }
        void submit(input).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setSaleId("");
            setAccountId("");
            setAmount("");
            setApplied("");
            setNote("");
            setMessage("Cobro guardado. Si lo reenviás igual, no se duplica.");
            onSaved("Cobro guardado.");
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Cobrar</legend>
        <FormSection title="Venta">
          {sales.length === 0 ? <Notice>No hay ventas con saldo para cobrar.</Notice> : null}
          <Select
            label="Venta"
            placeholder="Elegí una venta"
            value={saleId}
            searchable={sales.length > 5}
            searchPlaceholder="Buscar venta o cliente…"
            options={sales.map((item) => ({
              value: item.saleId,
              label: item.description,
              description: `${customerLabel(customers, item.customerPartyId)} · Saldo ${formatArsMinor(item.receivableOpenAmountMinor)}`,
            }))}
            onChange={(next) => {
              setSaleId(next);
              const open = sales.find((item) => item.saleId === next);
              const nextAmount =
                open === undefined ? "" : minorField(open.receivableOpenAmountMinor);
              setAmount(nextAmount);
              setApplied(nextAmount);
            }}
          />
          {sale === undefined ? null : (
            <p className="hint">
              Cliente: {customerName ?? sale.customerPartyId}. Saldo pendiente{" "}
              <span className="amount font-semibold text-ink-2">
                {formatArsMinor(sale.receivableOpenAmountMinor)}
              </span>
              .
            </p>
          )}
        </FormSection>
        <FormSection title="Medio de cobro">
          <SegmentedControl
            label="Medio"
            value={medium}
            fullWidth
            options={MEDIUM_OPTIONS}
            onChange={(next) => {
              setMedium(
                next === "transfer" || next === "cash" || next === "canje" || next === "check"
                  ? next
                  : "cash",
              );
              setAccountId("");
            }}
          />
          {byCheck ? null : (
            <Select
              label="Cuenta"
              placeholder="Elegí una cuenta"
              value={accountId}
              emptyMessage="No hay cuentas activas para este medio."
              options={visibleAccounts.map((item) => ({
                value: item.accountId,
                label: item.name,
                description: ACCOUNT_KIND_LABEL[item.kind],
                icon: Wallet,
              }))}
              onChange={setAccountId}
            />
          )}
          {byCheck ? (
            <>
              <FormGrid>
                <TextInput
                  label="Número"
                  value={checkNumber}
                  onChange={(event) => setCheckNumber(event.target.value)}
                />
                <TextInput
                  label="Banco"
                  value={issuerBank}
                  onChange={(event) => setIssuerBank(event.target.value)}
                />
              </FormGrid>
              <FormGrid>
                <DateInput
                  label="Emisión"
                  value={issueDate}
                  onChange={(event) => setIssueDate(event.target.value)}
                />
                <DateInput
                  label="Vencimiento"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                />
              </FormGrid>
            </>
          ) : null}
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
            {canSplit ? (
              <MoneyInput
                label="Aplicar a la venta"
                currency={currency}
                value={applied}
                placeholder="0,00"
                onChange={(event) => setApplied(event.target.value)}
              />
            ) : null}
          </FormGrid>
          <FormGrid>
            <DateInput
              label="Fecha"
              value={collectionDate}
              onChange={(event) => setCollectionDate(event.target.value)}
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
        {canje ? null : (
          <FormSection title="Retenciones">
            <FormGrid>
              <MoneyInput
                label="Retención"
                currency={currency}
                value={withholding}
                placeholder="0,00"
                onChange={(event) => setWithholding(event.target.value)}
              />
              <Select
                label="Tipo de retención"
                value={withholdingKind}
                options={WITHHOLDING_OPTIONS}
                onChange={(next) => setWithholdingKind(next as "" | WithholdingKind)}
              />
            </FormGrid>
          </FormSection>
        )}
        {canje ? (
          <p className="hint">El canje cancela la deuda y no entra en la caja.</p>
        ) : (
          <p className="hint">
            {sellerOnly || byCheck
              ? "El cobro se aplica entero a esa venta."
              : "Si aplicás menos de lo cobrado, el resto queda como saldo a favor del cliente. La retención no entra en la caja."}
          </p>
        )}
        <FormFooter
          message={message}
          summary={(() => {
            const receivedMinor = parseArsToMinor(amount);
            if (receivedMinor === undefined || withheld === null) {
              return null;
            }
            const cancels = (BigInt(receivedMinor) + withheld).toString();
            return (
              <Callout icon={HandCoins}>
                <p className="font-medium">
                  Cancela {formatArsMinor(cancels)} de la cuenta por cobrar.{" "}
                  {byCheck
                    ? `Queda en cartera ${formatArsMinor(receivedMinor)}.`
                    : canje
                      ? "El canje no entra en la caja."
                      : `Entra en caja ${formatArsMinor(receivedMinor)}.`}
                </p>
              </Callout>
            );
          })()}
        >
          <Button type="submit" pending={pending} disabled={sales.length === 0}>
            Guardar cobro
          </Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}

function SaleTable({
  sales,
  customers,
  sellers,
  filtered = false,
  canCollect = false,
  canChange = false,
  canInvoice = false,
  onCollect,
  onEdit,
  onVoid,
  onInvoice,
}: {
  sales: LoadResult<ConfirmedSaleRow[]> | undefined;
  customers: CatalogParty[];
  sellers: CatalogSeller[];
  filtered?: boolean;
  canCollect?: boolean;
  canChange?: boolean;
  canInvoice?: boolean;
  onCollect?: (sale: ConfirmedSaleRow) => void;
  onEdit?: (sale: ConfirmedSaleRow) => void;
  onVoid?: (sale: ConfirmedSaleRow) => void;
  onInvoice?: (sale: ConfirmedSaleRow) => void;
}) {
  const customerName = new Map(customers.map((party) => [party.partyId, party.displayName]));
  const sellerName = new Map(sellers.map((party) => [party.partyId, party.displayName]));
  if (sales === undefined) {
    return <Notice>Cargando ventas…</Notice>;
  }
  if (sales.status !== "ok") {
    return <Notice>{loadMessage(sales)}</Notice>;
  }
  if (sales.data.length === 0) {
    return filtered ? (
      <Notice>No hay ventas con esos filtros.</Notice>
    ) : (
      <EmptyState
        icon={ShoppingBag}
        title="Todavía no hay ventas confirmadas."
        detail="Las ventas del período aparecen acá apenas se confirman."
      />
    );
  }
  const withActions = canCollect || canChange || canInvoice;
  return (
    <Table label="Ventas confirmadas" compact>
      <thead>
        <tr>
          <Th>Fecha</Th>
          <Th>Cliente</Th>
          <Th>Vendedor</Th>
          <Th>Descripción</Th>
          <Th numeric>Neto</Th>
          <Th numeric>IVA</Th>
          <Th numeric>Total</Th>
          <Th numeric>Pendiente</Th>
          <Th>
            <span className="inline-flex items-center gap-1.5">
              Facturación
              <InfoTooltip text={BILLING_HELP} />
            </span>
          </Th>
          <Th>Cobro</Th>
          {withActions ? <Th className="w-28 min-w-28 !text-right">Acciones</Th> : null}
        </tr>
      </thead>
      <tbody>
        {sales.data.map((sale) => (
          <tr key={sale.saleId}>
            <Td className="whitespace-nowrap">{formatDay(sale.saleDate)}</Td>
            <Td>
              <Truncate
                text={customerName.get(sale.customerPartyId) ?? sale.customerPartyId}
                className="max-w-18 min-[1440px]:max-w-28 2xl:max-w-44"
              />
            </Td>
            <Td>
              <Truncate
                text={sellerName.get(sale.sellerPartyId) ?? sale.sellerPartyId}
                className="max-w-18 min-[1440px]:max-w-28 2xl:max-w-44"
              />
            </Td>
            <Td>
              <Truncate
                text={sale.description}
                className="max-w-24 min-[1440px]:max-w-40 2xl:max-w-64"
              />
            </Td>
            <Td numeric>{formatArsMinor(sale.netAmountMinor)}</Td>
            <Td numeric>{formatArsMinor(sale.vatAmountMinor)}</Td>
            <Td numeric className="font-semibold">
              {formatArsMinor(sale.totalAmountMinor)}
            </Td>
            <Td
              numeric
              className={
                openMinor(sale.receivableOpenAmountMinor) && sale.collectionState !== "voided"
                  ? "text-pending"
                  : "text-ink-3"
              }
            >
              {formatArsMinor(sale.receivableOpenAmountMinor)}
            </Td>
            <Td>
              <Badge tone={BILLING_TONE[sale.billingStatus]}>
                {BILLING_LABEL[sale.billingStatus]}
              </Badge>
              {sale.invoiceType === null || sale.invoiceNumber === null ? null : (
                <span className="block text-caption text-ink-3 whitespace-nowrap">
                  {invoiceReference(sale)}
                </span>
              )}
            </Td>
            <Td>
              <Badge tone={STATE_TONE[sale.collectionState]}>
                {STATE_LABEL[sale.collectionState]}
              </Badge>
            </Td>
            {withActions ? (
              <Td>
                <SaleActions
                  sale={sale}
                  canCollect={canCollect}
                  canChange={canChange}
                  canInvoice={canInvoice}
                  {...(onCollect === undefined ? {} : { onCollect })}
                  {...(onEdit === undefined ? {} : { onEdit })}
                  {...(onVoid === undefined ? {} : { onVoid })}
                  {...(onInvoice === undefined ? {} : { onInvoice })}
                />
              </Td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </Table>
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
    <Select
      label={label}
      placeholder={label === "Cliente" ? "Elegí un cliente" : "Elegí un vendedor"}
      value={value}
      searchable={parties.length > 5}
      searchPlaceholder={label === "Cliente" ? "Buscar cliente…" : "Buscar vendedor…"}
      emptyMessage={label === "Cliente" ? "No hay clientes activos." : "No hay vendedores activos."}
      options={parties.map((party) => ({ value: party.partyId, label: party.displayName }))}
      onChange={onChange}
    />
  );
}

function customerLabel(customers: CatalogParty[], partyId: string): string {
  return customers.find((party) => party.partyId === partyId)?.displayName ?? "Cliente";
}

function outcomeMessage(outcome: Exclude<SalesOutcome, "ok">): string {
  if (outcome === "invalid") {
    return "Revisá los datos.";
  }
  if (outcome === "conflict") {
    return "Esa clave ya se usó con otros datos.";
  }
  if (outcome === "locked") {
    return "La venta ya tiene cobros o cheques y no se puede modificar.";
  }
  if (outcome === "forbidden") {
    return "No tenés permiso para cargar esto.";
  }
  return "No pudimos guardar.";
}

function SaleActions({
  sale,
  canCollect,
  canChange,
  canInvoice,
  onCollect,
  onEdit,
  onVoid,
  onInvoice,
}: {
  sale: ConfirmedSaleRow;
  canCollect: boolean;
  canChange: boolean;
  canInvoice: boolean;
  onCollect?: (sale: ConfirmedSaleRow) => void;
  onEdit?: (sale: ConfirmedSaleRow) => void;
  onVoid?: (sale: ConfirmedSaleRow) => void;
  onInvoice?: (sale: ConfirmedSaleRow) => void;
}) {
  const open = openMinor(sale.receivableOpenAmountMinor);
  const clean =
    sale.collectionState === "pending" && sale.receivableOpenAmountMinor === sale.totalAmountMinor;
  return (
    <RowActions>
      {canInvoice &&
      sale.billingStatus === "pending_invoice" &&
      sale.collectionState !== "voided" &&
      onInvoice !== undefined ? (
        <IconButton label="Registrar factura" icon={FileText} onClick={() => onInvoice(sale)} />
      ) : null}
      {canCollect && open && sale.collectionState !== "voided" && onCollect !== undefined ? (
        <IconButton
          label="Cobrar"
          icon={HandCoins}
          tone="primary"
          onClick={() => onCollect(sale)}
        />
      ) : null}
      {canChange && clean && onEdit !== undefined && onVoid !== undefined ? (
        <>
          <IconButton label="Editar" icon={Pencil} onClick={() => onEdit(sale)} />
          <IconButton label="Anular" icon={Ban} tone="danger" onClick={() => onVoid(sale)} />
        </>
      ) : null}
      {canChange && !clean && sale.collectionState !== "voided" ? (
        <StatusIcon label={LOCKED_REASON} icon={Lock} />
      ) : null}
    </RowActions>
  );
}

function VoidSaleForm({
  sale,
  submit,
  onSaved,
}: {
  sale: ConfirmedSaleRow;
  submit: (input: {
    saleId: string;
    idempotencyKey: string;
    reason?: string;
  }) => Promise<SalesOutcome>;
  onSaved: (message: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) {
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          saleId: sale.saleId,
          idempotencyKey: crypto.randomUUID(),
          ...(reason.trim() === "" ? {} : { reason: reason.trim() }),
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            onSaved("Venta anulada.");
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Anular {sale.description}</legend>
        <div className="flex items-start gap-3 rounded-xl border border-negative-line bg-negative-soft px-4 py-3 text-body-sm text-negative">
          <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <p>
            La venta queda anulada, sin borrarla. Deja de sumar en Inicio, en el IVA estimado y en
            las comisiones. Solo se puede anular si todavía no tiene cobros ni cheques.
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-3 rounded-xl border border-line-soft bg-surface-sunken px-4 py-3 text-body-sm">
          <div>
            <dt className="text-micro text-ink-3 uppercase">Fecha</dt>
            <dd className="amount mt-0.5 font-medium text-ink">{formatDay(sale.saleDate)}</dd>
          </div>
          <div className="text-right">
            <dt className="text-micro text-ink-3 uppercase">Total</dt>
            <dd className="amount mt-0.5 font-semibold text-ink">
              {formatArsMinor(sale.totalAmountMinor)}
            </dd>
          </div>
        </dl>
        <TextInput
          label="Motivo (opcional)"
          value={reason}
          placeholder="Por qué se anula"
          onChange={(event) => setReason(event.target.value)}
        />
        <FormFooter message={message}>
          <Button type="submit" variant="danger" icon={Ban} pending={pending}>
            Anular venta
          </Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}

function InvoiceForm({
  sale,
  submit,
  onSaved,
}: {
  sale: ConfirmedSaleRow;
  submit: (input: InvoiceRegistrationInput) => Promise<SalesCommandResult>;
  onSaved: (message: string) => void;
}) {
  const [invoiceType, setInvoiceType] = useState<InvoiceType>("A");
  const [pointOfSale, setPointOfSale] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [cae, setCae] = useState("");
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const currentSignature = [invoiceType, pointOfSale, invoiceNumber, cae].join("\n");
  if (currentSignature !== signature) {
    setSignature(currentSignature);
    setCommand(newCommand());
  }
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const invoice = invoiceFromFields(invoiceType, pointOfSale, invoiceNumber, cae);
        if (pending || invoice === null) {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          saleId: sale.saleId,
          idempotencyKey: command.idempotencyKey,
          invoice,
        }).then((result) => {
          setPending(false);
          if (result.outcome === "ok") {
            onSaved("Factura registrada.");
            return;
          }
          setMessage(result.message ?? outcomeMessage(result.outcome));
        });
      }}
    >
      <fieldset>
        <legend>Registrar factura</legend>
        <FormSection title="Comprobante">
          <SegmentedControl
            label="Tipo de comprobante"
            value={invoiceType}
            fullWidth
            onChange={(next) => setInvoiceType(invoiceTypeOf(next))}
            options={INVOICE_TYPE_OPTIONS}
          />
          <FormGrid>
            <TextInput
              label="Punto de venta"
              inputMode="numeric"
              value={pointOfSale}
              placeholder="0001"
              onChange={(event) => setPointOfSale(event.target.value)}
            />
            <TextInput
              label="Número"
              inputMode="numeric"
              value={invoiceNumber}
              placeholder="00001234"
              onChange={(event) => setInvoiceNumber(event.target.value)}
            />
          </FormGrid>
          <TextInput
            label="CAE"
            inputMode="numeric"
            value={cae}
            hint="Opcional. Son 14 números."
            onChange={(event) => setCae(event.target.value)}
          />
        </FormSection>
        <FormFooter message={message}>
          <Button type="submit" pending={pending}>
            Registrar factura
          </Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}

/** Builds the invoice reference from the form fields, or null when one of them is not valid. */
function invoiceFromFields(
  invoiceType: InvoiceType,
  pointOfSale: string,
  invoiceNumber: string,
  cae: string,
): InvoiceInput | null {
  const point = wholeNumber(pointOfSale, 99999);
  const number = wholeNumber(invoiceNumber, 99999999);
  const caeValue = cae.trim();
  if (point === null || number === null || (caeValue !== "" && !/^\d{14}$/.test(caeValue))) {
    return null;
  }
  return {
    invoiceType,
    pointOfSale: point,
    invoiceNumber: number,
    ...(caeValue === "" ? {} : { cae: caeValue }),
  };
}

function wholeNumber(value: string, max: number): number | null {
  const trimmed = value.trim();
  if (!/^\d{1,8}$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  return parsed >= 1 && parsed <= max ? parsed : null;
}

function billingStatusOf(value: string): BillingStatus {
  return value === "invoiced" || value === "no_invoice" ? value : "pending_invoice";
}

function invoiceTypeOf(value: string): InvoiceType {
  return value === "B" || value === "C" ? value : "A";
}

/** The number as the accountant prints it: point of sale 0001, number 00001234. */
function invoiceReference(sale: ConfirmedSaleRow): string {
  const type = sale.invoiceType ?? "";
  const point = String(sale.invoicePointOfSale ?? 0).padStart(4, "0");
  const number = String(sale.invoiceNumber ?? 0).padStart(8, "0");
  return `Factura ${type} ${point}-${number}`;
}

function PeriodFilter({
  year,
  month,
  onYear,
  onMonth,
}: {
  year: string;
  month: string;
  onYear: (year: string) => void;
  onMonth: (month: string) => void;
}) {
  const current = Number(argentinaToday().slice(0, 4));
  const years = [current - 1, current, current + 1];
  return (
    <FilterBar>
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
        options={[
          { value: "all", label: "Todos los meses" },
          ...MONTHS.map((label, index) => ({ value: String(index + 1), label })),
        ]}
      />
    </FilterBar>
  );
}

function minorField(minor: string): string {
  return formatArsMinor(minor).replace("$ ", "");
}

function openMinor(value: string): boolean {
  return /^\d+$/.test(value) && BigInt(value) > 0n;
}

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

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function newCommand(): { id: string; idempotencyKey: string } {
  return { id: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() };
}
