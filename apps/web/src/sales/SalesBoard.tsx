import { Ban, HandCoins, Lock, Pencil } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Badge,
  Breakdown,
  Button,
  CurrencyField,
  Drawer,
  EmptyState,
  FilterBar,
  FilterSelect,
  IconButton,
  Notice,
  PageHeader,
  RowActions,
  Table,
  Tabs,
  Td,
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
import { saleBreakdown } from "./vat.js";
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
  rejectSaleProposal,
  submitSaleProposal,
  voidSale,
  type SalesOutcome,
  type SalesPeriod,
} from "./load.js";
import { ProposalPanel } from "./ProposalPanel.js";
import type {
  CollectionInput,
  ConfirmedSaleRow,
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
  voided: "neutral",
} as const;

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
  const [drawer, setDrawer] = useState<"venta" | "cobro" | "editar" | "anular" | null>(
    initialDrawer === "venta" || initialDrawer === "cobro" ? initialDrawer : null,
  );
  const [collectSaleId, setCollectSaleId] = useState("");
  const [editing, setEditing] = useState<ConfirmedSaleRow | null>(null);
  const [voiding, setVoiding] = useState<ConfirmedSaleRow | null>(null);

  if (layout === "drawers") {
    const canPropose = ready?.role === "ADMIN" || ready?.role === "SELLER";
    const canConfirm = ready?.role === "ADMIN";
    const activeCustomers =
      customers?.status === "ok" ? customers.data.filter((party) => party.status === "active") : [];
    const activeSellers =
      sellers?.status === "ok" ? sellers.data.filter((party) => party.status === "active") : [];
    const draftCount = proposals?.status === "ok" ? proposals.data.length : undefined;
    const savedInDrawer = (message: string) => {
      setVersion((current) => current + 1);
      setDrawer(null);
      toast(message);
    };
    return (
      <div>
        <PageHeader
          title="Ventas"
          description="Ventas confirmadas y lo que todavía falta cobrar."
          actions={
            <>
              {canConfirm || canPropose ? (
                <Button onClick={() => setDrawer("venta")}>Nueva venta</Button>
              ) : null}
            </>
          }
        />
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
        <div className="mt-4">
          {tab === "confirmadas" ? (
            <div className="grid gap-3">
              <PeriodFilter year={year} month={month} onYear={setYear} onMonth={setMonth} />
              <SaleTable
                sales={sales}
                customers={customers?.status === "ok" ? customers.data : []}
                sellers={sellers?.status === "ok" ? sellers.data : []}
                canCollect={
                  ready?.role === "ADMIN" || ready?.role === "OPERATOR" || ready?.role === "SELLER"
                }
                canChange={ready?.role === "ADMIN"}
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
            <div className="grid gap-3">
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
        <Drawer open={drawer === "venta"} title="Nueva venta" onClose={() => setDrawer(null)}>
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
        <Drawer open={drawer === "cobro"} title="Registrar cobro" onClose={() => setDrawer(null)}>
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
        <Drawer open={drawer === "editar"} title="Editar venta" onClose={() => setDrawer(null)}>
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
        <Drawer open={drawer === "anular"} title="Anular venta" onClose={() => setDrawer(null)}>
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
      <PageHeader title="Ventas" description="Ventas confirmadas y lo que todavía falta cobrar." />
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
  ].join("\n");
  if (currentSignature !== signature) {
    setSignature(currentSignature);
    setCommand(
      sale === undefined ? newCommand() : { id: sale.saleId, idempotencyKey: crypto.randomUUID() },
    );
  }
  const netPreview = parseArsToMinor(net);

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
          netAmountMinor === undefined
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
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setCustomerPartyId("");
            setSellerPartyId("");
            setDescription("");
            setNet("");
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
        <label>
          Descripción
          <input value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <label>
          Fecha
          <input
            type="date"
            value={saleDate}
            onChange={(event) => setSaleDate(event.target.value)}
          />
        </label>
        <label>
          Vencimiento
          <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
        <label>
          Fecha estimada de cobro
          <input
            type="date"
            value={expectedCashDate}
            onChange={(event) => setExpectedCashDate(event.target.value)}
          />
        </label>
        <CurrencyField value={currency} onChange={setCurrency} />
        <label>
          Neto
          <input value={net} inputMode="decimal" onChange={(event) => setNet(event.target.value)} />
        </label>
        <p className="hint">
          El IVA es 21 % y lo calcula el servidor.{" "}
          {editing
            ? "Solo se puede editar si todavía no tiene cobros ni cheques."
            : "Confirmar no mueve la caja."}
        </p>
        <div className="form-footer">
          {netPreview === undefined ? null : <Breakdown rows={saleBreakdown(netPreview)} />}
          <Button type="submit" disabled={pending}>
            {editing ? "Guardar cambios" : "Confirmar venta"}
          </Button>
          {message === undefined ? null : <p className="form-message">{message}</p>}
        </div>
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
        {sales.length === 0 ? (
          <p className="form-message">No hay ventas con saldo para cobrar.</p>
        ) : null}
        <label>
          Venta
          <select
            value={saleId}
            onChange={(event) => {
              const next = event.target.value;
              setSaleId(next);
              const open = sales.find((item) => item.saleId === next);
              const nextAmount =
                open === undefined ? "" : minorField(open.receivableOpenAmountMinor);
              setAmount(nextAmount);
              setApplied(nextAmount);
            }}
          >
            <option value="">Elegí una venta</option>
            {sales.map((item) => (
              <option key={item.saleId} value={item.saleId}>
                {item.description} · {formatArsMinor(item.receivableOpenAmountMinor)}
              </option>
            ))}
          </select>
        </label>
        {sale === undefined ? null : (
          <p className="hint">
            Cliente: {customerName ?? sale.customerPartyId}. Saldo pendiente{" "}
            {formatArsMinor(sale.receivableOpenAmountMinor)}.
          </p>
        )}
        <label>
          Medio
          <select
            value={medium}
            onChange={(event) => {
              const next = event.target.value;
              setMedium(
                next === "transfer" || next === "cash" || next === "canje" || next === "check"
                  ? next
                  : "cash",
              );
              setAccountId("");
            }}
          >
            <option value="transfer">Transferencia</option>
            <option value="cash">Efectivo</option>
            <option value="check">Cheque</option>
            <option value="canje">Canje</option>
          </select>
        </label>
        {byCheck ? null : (
          <label>
            Cuenta
            <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              <option value="">Elegí una cuenta</option>
              {visibleAccounts.map((item) => (
                <option key={item.accountId} value={item.accountId}>
                  {item.name} ·{" "}
                  {item.kind === "bank" ? "Banco" : item.kind === "cash" ? "Efectivo" : "Canje"}
                </option>
              ))}
            </select>
          </label>
        )}
        {byCheck ? (
          <>
            <label>
              Número
              <input value={checkNumber} onChange={(event) => setCheckNumber(event.target.value)} />
            </label>
            <label>
              Banco
              <input value={issuerBank} onChange={(event) => setIssuerBank(event.target.value)} />
            </label>
            <label>
              Emisión
              <input
                type="date"
                value={issueDate}
                onChange={(event) => setIssueDate(event.target.value)}
              />
            </label>
            <label>
              Vencimiento
              <input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </label>
          </>
        ) : null}
        <label>
          Importe
          <input
            value={amount}
            inputMode="decimal"
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        {canSplit ? (
          <label>
            Aplicar a la venta
            <input
              value={applied}
              inputMode="decimal"
              onChange={(event) => setApplied(event.target.value)}
            />
          </label>
        ) : null}
        <label>
          Fecha
          <input
            type="date"
            value={collectionDate}
            onChange={(event) => setCollectionDate(event.target.value)}
          />
        </label>
        <CurrencyField value={currency} onChange={setCurrency} />
        <label>
          Nota
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        {canje ? null : (
          <fieldset>
            <legend>Retenciones</legend>
            <label>
              Retención
              <input
                value={withholding}
                inputMode="decimal"
                onChange={(event) => setWithholding(event.target.value)}
              />
            </label>
            <label>
              Tipo de retención
              <select
                value={withholdingKind}
                onChange={(event) => setWithholdingKind(event.target.value as "" | WithholdingKind)}
              >
                <option value="">Sin tipo</option>
                <option value="iibb">IIBB</option>
                <option value="ganancias">Ganancias</option>
                <option value="suss">SUSS</option>
                <option value="iva">IVA</option>
                <option value="otra">Otra</option>
              </select>
            </label>
          </fieldset>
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
        <div className="form-footer">
          {(() => {
            const receivedMinor = parseArsToMinor(amount);
            if (receivedMinor === undefined || withheld === null) {
              return null;
            }
            const cancels = (BigInt(receivedMinor) + withheld).toString();
            return (
              <p className="rounded-xl bg-[#F6F6FF] px-3 py-2.5 text-sm font-medium">
                Cancela {formatArsMinor(cancels)} de la cuenta por cobrar.{" "}
                {byCheck
                  ? `Queda en cartera ${formatArsMinor(receivedMinor)}.`
                  : canje
                    ? "El canje no entra en la caja."
                    : `Entra en caja ${formatArsMinor(receivedMinor)}.`}
              </p>
            );
          })()}
          <Button type="submit" disabled={pending || sales.length === 0}>
            Guardar cobro
          </Button>
          {message === undefined ? null : <p className="form-message">{message}</p>}
        </div>
      </fieldset>
    </form>
  );
}

function SaleTable({
  sales,
  customers,
  sellers,
  canCollect = false,
  canChange = false,
  onCollect,
  onEdit,
  onVoid,
}: {
  sales: LoadResult<ConfirmedSaleRow[]> | undefined;
  customers: CatalogParty[];
  sellers: CatalogSeller[];
  canCollect?: boolean;
  canChange?: boolean;
  onCollect?: (sale: ConfirmedSaleRow) => void;
  onEdit?: (sale: ConfirmedSaleRow) => void;
  onVoid?: (sale: ConfirmedSaleRow) => void;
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
    return <EmptyState title="Todavía no hay ventas confirmadas." />;
  }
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
          <Th>Estado</Th>
          {canCollect || canChange ? <Th className="w-28 min-w-28 !text-right">Acciones</Th> : null}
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
            <Td numeric>{formatArsMinor(sale.totalAmountMinor)}</Td>
            <Td numeric>{formatArsMinor(sale.receivableOpenAmountMinor)}</Td>
            <Td>
              <Badge tone={STATE_TONE[sale.collectionState]}>
                {STATE_LABEL[sale.collectionState]}
              </Badge>
            </Td>
            {canCollect || canChange ? (
              <Td>
                <SaleActions
                  sale={sale}
                  canCollect={canCollect}
                  canChange={canChange}
                  {...(onCollect === undefined ? {} : { onCollect })}
                  {...(onEdit === undefined ? {} : { onEdit })}
                  {...(onVoid === undefined ? {} : { onVoid })}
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
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{label === "Cliente" ? "Elegí un cliente" : "Elegí un vendedor"}</option>
        {parties.map((party) => (
          <option key={party.partyId} value={party.partyId}>
            {party.displayName}
          </option>
        ))}
      </select>
    </label>
  );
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
  onCollect,
  onEdit,
  onVoid,
}: {
  sale: ConfirmedSaleRow;
  canCollect: boolean;
  canChange: boolean;
  onCollect?: (sale: ConfirmedSaleRow) => void;
  onEdit?: (sale: ConfirmedSaleRow) => void;
  onVoid?: (sale: ConfirmedSaleRow) => void;
}) {
  const open = openMinor(sale.receivableOpenAmountMinor);
  const clean =
    sale.collectionState === "pending" && sale.receivableOpenAmountMinor === sale.totalAmountMinor;
  return (
    <RowActions>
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
        <span
          role="img"
          aria-label={LOCKED_REASON}
          title={LOCKED_REASON}
          className="inline-flex size-8 shrink-0 items-center justify-center text-[#6B6578]"
        >
          <Lock size={16} aria-hidden="true" />
        </span>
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
        <p className="hint">
          La venta queda anulada, sin borrarla. Deja de sumar en Inicio, en el IVA estimado y en las
          comisiones. Solo se puede anular si todavía no tiene cobros ni cheques.
        </p>
        <label>
          Motivo (opcional)
          <input value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <div className="form-footer">
          <Button type="submit" variant="danger" disabled={pending}>
            Anular venta
          </Button>
          {message === undefined ? null : <p className="form-message">{message}</p>}
        </div>
      </fieldset>
    </form>
  );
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
      <FilterSelect label="Año" value={year} onChange={(event) => onYear(event.target.value)}>
        {years.map((item) => (
          <option key={item} value={String(item)}>
            {item}
          </option>
        ))}
      </FilterSelect>
      <FilterSelect label="Mes" value={month} onChange={(event) => onMonth(event.target.value)}>
        <option value="all">Todos</option>
        {MONTHS.map((label, index) => (
          <option key={label} value={String(index + 1)}>
            {label}
          </option>
        ))}
      </FilterSelect>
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
