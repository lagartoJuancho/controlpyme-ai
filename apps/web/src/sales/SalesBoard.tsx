import { useEffect, useState } from "react";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogAccount, CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import { formatArsMinor } from "../money/format-ars.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import "../catalog/catalog.css";
import {
  confirmSale,
  confirmSaleProposal,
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
  type SalesOutcome,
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
} as const;

interface SalesBoardProps {
  loadSales?: () => Promise<LoadResult<ConfirmedSaleRow[]>>;
  loadProposals?: () => Promise<LoadResult<SaleProposalRow[]>>;
  loadCustomers?: () => Promise<LoadResult<CatalogParty[]>>;
  loadSellers?: () => Promise<LoadResult<CatalogSeller[]>>;
  loadAccounts?: () => Promise<LoadResult<CatalogAccount[]>>;
  session?: () => Promise<SalesSession>;
  confirmSale?: typeof confirmSale;
  recordCollection?: typeof recordCollection;
  submitProposal?: (csrfToken: string, input: ProposalInput) => Promise<SalesOutcome>;
  correctProposal?: (csrfToken: string, input: ProposalCorrectionInput) => Promise<SalesOutcome>;
  confirmProposal?: (csrfToken: string, input: ProposalResolutionInput) => Promise<SalesOutcome>;
  rejectProposal?: (csrfToken: string, input: ProposalResolutionInput) => Promise<SalesOutcome>;
}

export function SalesBoard({
  loadSales: readSales = loadSales,
  loadProposals: readProposals = loadSaleProposals,
  loadCustomers: readCustomers = loadSaleCustomers,
  loadSellers: readSellers = loadSaleSellers,
  loadAccounts: readAccounts = loadSaleAccounts,
  session = loadSalesSession,
  confirmSale: saveSale = confirmSale,
  recordCollection: saveCollection = recordCollection,
  submitProposal: saveProposal = submitSaleProposal,
  correctProposal: saveCorrection = correctSaleProposal,
  confirmProposal: saveConfirmation = confirmSaleProposal,
  rejectProposal: saveRejection = rejectSaleProposal,
}: SalesBoardProps) {
  const [sales, setSales] = useState<LoadResult<ConfirmedSaleRow[]> | undefined>();
  const [proposals, setProposals] = useState<LoadResult<SaleProposalRow[]> | undefined>();
  const [customers, setCustomers] = useState<LoadResult<CatalogParty[]> | undefined>();
  const [sellers, setSellers] = useState<LoadResult<CatalogSeller[]> | undefined>();
  const [accounts, setAccounts] = useState<LoadResult<CatalogAccount[]> | undefined>();
  const [write, setWrite] = useState<SalesSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void Promise.all([
      readSales(),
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
  }, [readSales, readProposals, readCustomers, readSellers, readAccounts, version]);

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

  return (
    <div className="catalog-page">
      <h1>Ventas</h1>
      <p className="catalog-lead">Ventas confirmadas y lo que todavía falta cobrar.</p>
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
      <p className="catalog-note">
        Confirmar una venta no mueve la caja ni emite factura. Un borrador tampoco calcula IVA ni
        abre una cuenta por cobrar hasta que un administrador lo confirma. La comisión sigue sin
        calcularse.
      </p>
    </div>
  );
}

function ConfirmSaleForm({
  customers,
  sellers,
  submit,
  onSaved,
}: {
  customers: CatalogParty[];
  sellers: CatalogSeller[];
  submit: (input: SaleInput) => Promise<SalesOutcome>;
  onSaved: () => void;
}) {
  const [customerPartyId, setCustomerPartyId] = useState("");
  const [sellerPartyId, setSellerPartyId] = useState("");
  const [description, setDescription] = useState("");
  const [saleDate, setSaleDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [expectedCashDate, setExpectedCashDate] = useState(today);
  const [currency, setCurrency] = useState("ARS");
  const [net, setNet] = useState("");
  const [command, setCommand] = useState(newCommand);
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
    setCommand(newCommand());
  }

  return (
    <form
      className="catalog-form"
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
            setMessage("Venta confirmada. Si la reenviás igual, no se duplica.");
            onSaved();
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Confirmar venta</legend>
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
          Fecha de caja
          <input
            type="date"
            value={expectedCashDate}
            onChange={(event) => setExpectedCashDate(event.target.value)}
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
          Neto
          <input value={net} inputMode="decimal" onChange={(event) => setNet(event.target.value)} />
        </label>
        <p className="catalog-note">
          El IVA es 21 % y lo calcula el servidor. Confirmar no mueve la caja.
        </p>
        <button type="submit" disabled={pending}>
          Confirmar venta
        </button>
        {message === undefined ? null : <p className="catalog-message">{message}</p>}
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
}: {
  sales: ConfirmedSaleRow[];
  accounts: CatalogAccount[];
  customers: CatalogParty[];
  sellerOnly: boolean;
  submit: (input: CollectionInput) => Promise<SalesOutcome>;
  onSaved: () => void;
}) {
  const [saleId, setSaleId] = useState("");
  const [medium, setMedium] = useState<"account" | "check">("account");
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [applied, setApplied] = useState("");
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
  const canje = !byCheck && account?.kind === "canje";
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
      className="catalog-form"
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
            onSaved();
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Cobrar</legend>
        {sales.length === 0 ? (
          <p className="catalog-message">No hay ventas con saldo para cobrar.</p>
        ) : null}
        <label>
          Venta
          <select value={saleId} onChange={(event) => setSaleId(event.target.value)}>
            <option value="">Elegí una venta</option>
            {sales.map((item) => (
              <option key={item.saleId} value={item.saleId}>
                {item.description} · {formatArsMinor(item.receivableOpenAmountMinor)}
              </option>
            ))}
          </select>
        </label>
        {sale === undefined ? null : (
          <p className="catalog-note">Cliente: {customerName ?? sale.customerPartyId}</p>
        )}
        <label>
          Medio
          <select
            value={medium}
            onChange={(event) => setMedium(event.target.value === "check" ? "check" : "account")}
          >
            <option value="account">Efectivo o transferencia</option>
            <option value="check">Cheque</option>
          </select>
        </label>
        {byCheck ? null : (
          <label>
            Cuenta
            <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              <option value="">Elegí una cuenta</option>
              {accounts.map((item) => (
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
        {canje ? null : (
          <>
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
          </>
        )}
        {(() => {
          const receivedMinor = parseArsToMinor(amount);
          if (receivedMinor === undefined || withheld === null) {
            return null;
          }
          const cancels = (BigInt(receivedMinor) + withheld).toString();
          return (
            <p className="catalog-note">
              Cancela {formatArsMinor(cancels)} de la cuenta por cobrar.{" "}
              {byCheck
                ? `Queda en cartera ${formatArsMinor(receivedMinor)}.`
                : canje
                  ? "El canje no entra en la caja."
                  : `Entra en caja ${formatArsMinor(receivedMinor)}.`}
            </p>
          );
        })()}
        {canje ? (
          <p className="catalog-note">El canje cancela la deuda y no entra en la caja.</p>
        ) : (
          <p className="catalog-note">
            {sellerOnly || byCheck
              ? "El cobro se aplica entero a esa venta."
              : "Si aplicás menos de lo cobrado, el resto queda como saldo a favor del cliente. La retención no entra en la caja."}
          </p>
        )}
        <button type="submit" disabled={pending || sales.length === 0}>
          Guardar cobro
        </button>
        {message === undefined ? null : <p className="catalog-message">{message}</p>}
      </fieldset>
    </form>
  );
}

function SaleTable({
  sales,
  customers,
  sellers,
}: {
  sales: LoadResult<ConfirmedSaleRow[]> | undefined;
  customers: CatalogParty[];
  sellers: CatalogSeller[];
}) {
  const customerName = new Map(customers.map((party) => [party.partyId, party.displayName]));
  const sellerName = new Map(sellers.map((party) => [party.partyId, party.displayName]));
  return (
    <section className="catalog-section" aria-label="Ventas confirmadas">
      <h2>Listado</h2>
      {sales === undefined ? <p className="catalog-message">Cargando ventas…</p> : null}
      {sales !== undefined && sales.status !== "ok" ? (
        <p className="catalog-message">{loadMessage(sales)}</p>
      ) : null}
      {sales?.status === "ok" && sales.data.length === 0 ? (
        <p className="catalog-message">Todavía no hay ventas confirmadas.</p>
      ) : null}
      {sales?.status === "ok" && sales.data.length > 0 ? (
        <table className="catalog-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Cliente</th>
              <th>Vendedor</th>
              <th>Descripción</th>
              <th>Neto</th>
              <th>IVA</th>
              <th>Total</th>
              <th>Pendiente</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {sales.data.map((sale) => (
              <tr key={sale.saleId}>
                <td>{sale.saleDate}</td>
                <td>{customerName.get(sale.customerPartyId) ?? sale.customerPartyId}</td>
                <td>{sellerName.get(sale.sellerPartyId) ?? sale.sellerPartyId}</td>
                <td>{sale.description}</td>
                <td className="catalog-amount">{formatArsMinor(sale.netAmountMinor)}</td>
                <td className="catalog-amount">{formatArsMinor(sale.vatAmountMinor)}</td>
                <td className="catalog-amount">{formatArsMinor(sale.totalAmountMinor)}</td>
                <td className="catalog-amount">{formatArsMinor(sale.receivableOpenAmountMinor)}</td>
                <td>{STATE_LABEL[sale.collectionState]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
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
