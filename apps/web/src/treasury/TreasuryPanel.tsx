import { useEffect, useState } from "react";
import { Button, Drawer } from "../components/ui/index.js";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogAccount, CatalogParty, LoadResult } from "../catalog/types.js";
import { usdMinorFromArsAtRate } from "../money/blue-dollar.js";
import { formatArsMinor, formatUsdMinor } from "../money/format-ars.js";
import { parseBlueRate } from "../money/parse-blue-rate.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import "../catalog/catalog.css";
import {
  loadOpenings,
  loadTransfers,
  loadTreasuryAccounts,
  loadTreasuryPartners,
  loadTreasurySession,
  loadWithdrawals,
  recordOpening,
  recordTransfer,
  recordWithdrawal,
  type TreasuryOutcome,
} from "./load.js";
import type {
  OpeningInput,
  OpeningRow,
  TransferInput,
  TransferRow,
  TreasurySession,
  WithdrawalInput,
  WithdrawalRow,
} from "./types.js";

interface TreasuryPanelProps {
  loadOpenings?: () => Promise<LoadResult<OpeningRow[]>>;
  loadWithdrawals?: () => Promise<LoadResult<WithdrawalRow[]>>;
  loadTransfers?: () => Promise<LoadResult<TransferRow[]>>;
  loadPartners?: () => Promise<LoadResult<CatalogParty[]>>;
  loadAccounts?: () => Promise<LoadResult<CatalogAccount[]>>;
  session?: () => Promise<TreasurySession>;
  recordOpening?: typeof recordOpening;
  recordWithdrawal?: typeof recordWithdrawal;
  recordTransfer?: typeof recordTransfer;
  focus?: "all" | "opening" | "withdrawal" | "transfer" | "movements";
  layout?: "inline" | "drawers";
  initialDrawer?: string | null;
}

export function TreasuryPanel({
  loadOpenings: readOpenings = loadOpenings,
  loadWithdrawals: readWithdrawals = loadWithdrawals,
  loadTransfers: readTransfers = loadTransfers,
  loadPartners: readPartners = loadTreasuryPartners,
  loadAccounts: readAccounts = loadTreasuryAccounts,
  session = loadTreasurySession,
  recordOpening: saveOpening = recordOpening,
  recordWithdrawal: saveWithdrawal = recordWithdrawal,
  recordTransfer: saveTransfer = recordTransfer,
  focus = "all",
  layout = "inline",
  initialDrawer = null,
}: TreasuryPanelProps) {
  const [openings, setOpenings] = useState<LoadResult<OpeningRow[]> | undefined>();
  const [withdrawals, setWithdrawals] = useState<LoadResult<WithdrawalRow[]> | undefined>();
  const [transfers, setTransfers] = useState<LoadResult<TransferRow[]> | undefined>();
  const [partners, setPartners] = useState<LoadResult<CatalogParty[]> | undefined>();
  const [accounts, setAccounts] = useState<LoadResult<CatalogAccount[]> | undefined>();
  const [write, setWrite] = useState<TreasurySession>({ status: "hidden" });
  const [version, setVersion] = useState(0);
  const [drawer, setDrawer] = useState<"opening" | "withdrawal" | "transfer" | null>(
    initialDrawer === "opening" || initialDrawer === "withdrawal" || initialDrawer === "transfer"
      ? initialDrawer
      : null,
  );

  useEffect(() => {
    let active = true;
    void Promise.all([
      readOpenings(),
      readWithdrawals(),
      readTransfers(),
      readPartners(),
      readAccounts(),
    ]).then(([nextOpenings, nextWithdrawals, nextTransfers, nextPartners, nextAccounts]) => {
      if (!active) {
        return;
      }
      setOpenings(nextOpenings);
      setWithdrawals(nextWithdrawals);
      setTransfers(nextTransfers);
      setPartners(nextPartners);
      setAccounts(nextAccounts);
    });
    return () => {
      active = false;
    };
  }, [readOpenings, readWithdrawals, readTransfers, readPartners, readAccounts, version]);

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
  const money =
    accounts?.status === "ok"
      ? accounts.data.filter(
          (account) =>
            account.status === "active" &&
            account.movesCash &&
            (account.kind === "bank" || account.kind === "cash"),
        )
      : [];
  const partnerRows = partners?.status === "ok" ? partners.data : [];
  const accountRows = accounts?.status === "ok" ? accounts.data : [];

  return (
    <section className="catalog-section" aria-label="Movimientos de caja">
      <h2>Movimientos</h2>
      {layout === "drawers" && canWrite && focus !== "movements" ? (
        <div className="mb-3 flex flex-wrap gap-2">
          {focus === "all" || focus === "opening" ? (
            <Button onClick={() => setDrawer("opening")}>Saldo inicial</Button>
          ) : null}
          {focus === "all" || focus === "withdrawal" ? (
            <Button onClick={() => setDrawer("withdrawal")}>Registrar retiro</Button>
          ) : null}
          {focus === "all" || focus === "transfer" ? (
            <Button onClick={() => setDrawer("transfer")}>Transferir</Button>
          ) : null}
        </div>
      ) : null}
      {canWrite &&
      ready !== undefined &&
      layout === "inline" &&
      (focus === "all" || focus === "opening") ? (
        <OpeningForm
          accounts={money}
          submit={(input) => saveOpening(ready.csrfToken, input)}
          onSaved={() => setVersion((current) => current + 1)}
        />
      ) : null}
      {canWrite &&
      ready !== undefined &&
      layout === "inline" &&
      (focus === "all" || focus === "withdrawal") ? (
        <WithdrawalForm
          accounts={money}
          partners={partnerRows.filter((party) => party.status === "active")}
          submit={(input) => saveWithdrawal(ready.csrfToken, input)}
          onSaved={() => setVersion((current) => current + 1)}
        />
      ) : null}
      {canWrite &&
      ready !== undefined &&
      layout === "inline" &&
      (focus === "all" || focus === "transfer") ? (
        <TransferForm
          accounts={money}
          submit={(input) => saveTransfer(ready.csrfToken, input)}
          onSaved={() => setVersion((current) => current + 1)}
        />
      ) : null}
      <Drawer
        open={layout === "drawers" && drawer === "opening"}
        title="Saldo inicial"
        onClose={() => setDrawer(null)}
      >
        {canWrite && ready !== undefined ? (
          <OpeningForm
            accounts={money}
            submit={(input) => saveOpening(ready.csrfToken, input)}
            onSaved={() => setVersion((current) => current + 1)}
          />
        ) : null}
      </Drawer>
      <Drawer
        open={layout === "drawers" && drawer === "withdrawal"}
        title="Registrar retiro"
        onClose={() => setDrawer(null)}
      >
        {canWrite && ready !== undefined ? (
          <WithdrawalForm
            accounts={money}
            partners={partnerRows.filter((party) => party.status === "active")}
            submit={(input) => saveWithdrawal(ready.csrfToken, input)}
            onSaved={() => setVersion((current) => current + 1)}
          />
        ) : null}
      </Drawer>
      <Drawer
        open={layout === "drawers" && drawer === "transfer"}
        title="Transferir"
        onClose={() => setDrawer(null)}
      >
        {canWrite && ready !== undefined ? (
          <TransferForm
            accounts={money}
            submit={(input) => saveTransfer(ready.csrfToken, input)}
            onSaved={() => setVersion((current) => current + 1)}
          />
        ) : null}
      </Drawer>
      {focus === "all" || focus === "opening" || focus === "movements" ? (
        <MovementList title="Saldos iniciales" rows={openings} render={openingLine(accountRows)} />
      ) : null}
      {focus === "all" || focus === "withdrawal" || focus === "movements" ? (
        <MovementList
          title="Retiros de socios"
          rows={withdrawals}
          render={withdrawalLine(accountRows, partnerRows)}
        />
      ) : null}
      {focus === "all" || focus === "transfer" || focus === "movements" ? (
        <MovementList title="Transferencias" rows={transfers} render={transferLine(accountRows)} />
      ) : null}
      <p className="catalog-note">
        La fecha de corte del saldo inicial la elegís al cargarlo. El saldo no es un ingreso del
        período. El retiro no es un gasto. La transferencia no incluye comisiones del banco. Los
        aportes de capital no se cargan acá.
      </p>
    </section>
  );
}

function OpeningForm({
  accounts,
  submit,
  onSaved,
}: {
  accounts: CatalogAccount[];
  submit: (input: OpeningInput) => Promise<TreasuryOutcome>;
  onSaved: () => void;
}) {
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [balanceDate, setBalanceDate] = useState(today);
  const [currency, setCurrency] = useState("ARS");
  const [provenance, setProvenance] = useState("");
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const currentSignature = [accountId, amount, balanceDate, currency, provenance].join("\n");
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
        if (pending || accountId === "" || amountMinor === undefined || provenance.trim() === "") {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          openingBalanceId: command.id,
          idempotencyKey: command.idempotencyKey,
          financialAccountId: accountId,
          amountMinor,
          balanceDate,
          currency: currency.trim().toUpperCase(),
          provenance: provenance.trim(),
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setAccountId("");
            setAmount("");
            setProvenance("");
            setMessage("Saldo inicial guardado. Si lo reenviás igual, no se duplica.");
            onSaved();
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Saldo inicial</legend>
        <AccountSelect
          label="Cuenta"
          value={accountId}
          accounts={accounts}
          onChange={setAccountId}
        />
        <label>
          Importe
          <input
            value={amount}
            inputMode="decimal"
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label>
          Fecha de corte
          <input
            type="date"
            value={balanceDate}
            onChange={(event) => setBalanceDate(event.target.value)}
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
          Procedencia
          <input value={provenance} onChange={(event) => setProvenance(event.target.value)} />
        </label>
        <button type="submit" disabled={pending}>
          Cargar saldo
        </button>
        {message === undefined ? null : <p className="catalog-message">{message}</p>}
      </fieldset>
    </form>
  );
}

function WithdrawalForm({
  accounts,
  partners,
  submit,
  onSaved,
}: {
  accounts: CatalogAccount[];
  partners: CatalogParty[];
  submit: (input: WithdrawalInput) => Promise<TreasuryOutcome>;
  onSaved: () => void;
}) {
  const [partnerId, setPartnerId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [withdrawalDate, setWithdrawalDate] = useState(today);
  const [currency, setCurrency] = useState("ARS");
  const [reference, setReference] = useState("");
  const [blueRate, setBlueRate] = useState("");
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const currentSignature = [
    partnerId,
    accountId,
    amount,
    withdrawalDate,
    currency,
    reference,
    blueRate,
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
        const quote = blueRate.trim() === "" ? undefined : parseBlueRate(blueRate);
        if (pending || partnerId === "" || accountId === "" || amountMinor === undefined) {
          setMessage("Revisá los datos.");
          return;
        }
        if (blueRate.trim() !== "" && quote === undefined) {
          setMessage("La cotización tiene que ser mayor que cero.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          withdrawalId: command.id,
          idempotencyKey: command.idempotencyKey,
          partnerPartyId: partnerId,
          financialAccountId: accountId,
          amountMinor,
          withdrawalDate,
          currency: currency.trim().toUpperCase(),
          ...(reference.trim() === "" ? {} : { reference: reference.trim() }),
          ...(quote === undefined ? {} : { blueRateArsPerUsd: quote }),
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setPartnerId("");
            setAccountId("");
            setAmount("");
            setReference("");
            setBlueRate("");
            setMessage("Retiro guardado. Si lo reenviás igual, no se duplica.");
            onSaved();
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Retiro de socio</legend>
        <label>
          Socio
          <select value={partnerId} onChange={(event) => setPartnerId(event.target.value)}>
            <option value="">Elegí un socio</option>
            {partners.map((party) => (
              <option key={party.partyId} value={party.partyId}>
                {party.displayName}
              </option>
            ))}
          </select>
        </label>
        <AccountSelect
          label="Cuenta"
          value={accountId}
          accounts={accounts}
          onChange={setAccountId}
        />
        <label>
          Importe
          <input
            value={amount}
            inputMode="decimal"
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label>
          Fecha
          <input
            type="date"
            value={withdrawalDate}
            onChange={(event) => setWithdrawalDate(event.target.value)}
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
          Referencia
          <input value={reference} onChange={(event) => setReference(event.target.value)} />
        </label>
        <label>
          Cotización dólar blue
          <input
            value={blueRate}
            inputMode="decimal"
            onChange={(event) => setBlueRate(event.target.value)}
          />
        </label>
        <p>{usdPreview(amount, blueRate)}</p>
        <button type="submit" disabled={pending}>
          Registrar retiro
        </button>
        {message === undefined ? null : <p className="catalog-message">{message}</p>}
      </fieldset>
    </form>
  );
}

function TransferForm({
  accounts,
  submit,
  onSaved,
}: {
  accounts: CatalogAccount[];
  submit: (input: TransferInput) => Promise<TreasuryOutcome>;
  onSaved: () => void;
}) {
  const [sourceAccountId, setSourceAccountId] = useState("");
  const [destinationAccountId, setDestinationAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [transferDate, setTransferDate] = useState(today);
  const [currency, setCurrency] = useState("ARS");
  const [reference, setReference] = useState("");
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const currentSignature = [
    sourceAccountId,
    destinationAccountId,
    amount,
    transferDate,
    currency,
    reference,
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
        if (
          pending ||
          sourceAccountId === "" ||
          destinationAccountId === "" ||
          sourceAccountId === destinationAccountId ||
          amountMinor === undefined
        ) {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          transferId: command.id,
          idempotencyKey: command.idempotencyKey,
          sourceAccountId,
          destinationAccountId,
          amountMinor,
          transferDate,
          currency: currency.trim().toUpperCase(),
          ...(reference.trim() === "" ? {} : { reference: reference.trim() }),
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setSourceAccountId("");
            setDestinationAccountId("");
            setAmount("");
            setReference("");
            setMessage("Transferencia guardada. Si la reenviás igual, no se duplica.");
            onSaved();
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Transferir</legend>
        <AccountSelect
          label="Desde"
          value={sourceAccountId}
          accounts={accounts}
          onChange={setSourceAccountId}
        />
        <AccountSelect
          label="Hacia"
          value={destinationAccountId}
          accounts={accounts}
          onChange={setDestinationAccountId}
        />
        <label>
          Importe
          <input
            value={amount}
            inputMode="decimal"
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label>
          Fecha
          <input
            type="date"
            value={transferDate}
            onChange={(event) => setTransferDate(event.target.value)}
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
          Referencia
          <input value={reference} onChange={(event) => setReference(event.target.value)} />
        </label>
        <button type="submit" disabled={pending}>
          Transferir
        </button>
        {message === undefined ? null : <p className="catalog-message">{message}</p>}
      </fieldset>
    </form>
  );
}

function MovementList<T>({
  title,
  rows,
  render,
}: {
  title: string;
  rows: LoadResult<T[]> | undefined;
  render: (row: T) => string;
}) {
  return (
    <section>
      <h3>{title}</h3>
      {rows === undefined ? null : rows.status === "ok" ? (
        rows.data.length === 0 ? (
          <p className="catalog-message">Todavía no hay movimientos.</p>
        ) : (
          <ul>
            {rows.data.map((row) => (
              <li key={render(row)}>{render(row)}</li>
            ))}
          </ul>
        )
      ) : (
        <p>{loadMessage(rows)}</p>
      )}
    </section>
  );
}

function AccountSelect({
  label,
  value,
  accounts,
  onChange,
}: {
  label: string;
  value: string;
  accounts: CatalogAccount[];
  onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Elegí una cuenta</option>
        {accounts.map((account) => (
          <option key={account.accountId} value={account.accountId}>
            {account.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function openingLine(accounts: CatalogAccount[]) {
  return (row: OpeningRow) =>
    `${row.balanceDate} · ${nameOf(accounts, row.financialAccountId)} · ${formatArsMinor(row.amountMinor)} · ${row.provenance}`;
}

function withdrawalLine(accounts: CatalogAccount[], partners: CatalogParty[]) {
  return (row: WithdrawalRow) => {
    const usd =
      row.blueRateArsPerUsd === null || row.usdAmountMinor === null
        ? "sin cotización"
        : formatUsdMinor(row.usdAmountMinor);
    return `${row.withdrawalDate} · ${partnerName(partners, row.partnerPartyId)} · ${nameOf(accounts, row.financialAccountId)} · ${formatArsMinor(row.amountMinor)} · ${usd}`;
  };
}

function usdPreview(amount: string, blueRate: string): string {
  if (blueRate.trim() === "") {
    return "sin cotización";
  }
  const quote = parseBlueRate(blueRate);
  const amountMinor = parseArsToMinor(amount);
  if (quote === undefined) {
    return "La cotización tiene que ser mayor que cero.";
  }
  if (amountMinor === undefined) {
    return "Completá el importe para ver el equivalente.";
  }
  try {
    return `Equivalente ${formatUsdMinor(usdMinorFromArsAtRate(BigInt(amountMinor), quote).toString())}`;
  } catch {
    return "La cotización tiene que ser mayor que cero.";
  }
}

function transferLine(accounts: CatalogAccount[]) {
  return (row: TransferRow) =>
    `${row.transferDate} · ${nameOf(accounts, row.sourceAccountId)} → ${nameOf(accounts, row.destinationAccountId)} · ${formatArsMinor(row.amountMinor)}`;
}

function nameOf(accounts: CatalogAccount[], accountId: string): string {
  return accounts.find((account) => account.accountId === accountId)?.name ?? accountId;
}

function partnerName(partners: CatalogParty[], partnerPartyId: string): string {
  return partners.find((party) => party.partyId === partnerPartyId)?.displayName ?? partnerPartyId;
}

function outcomeMessage(outcome: Exclude<TreasuryOutcome, "ok">): string {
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

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function newCommand(): { id: string; idempotencyKey: string } {
  return { id: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() };
}
