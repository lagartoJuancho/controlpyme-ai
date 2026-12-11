import { ArrowLeftRight, DollarSign, HandCoins, Landmark, Plus, Undo2, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Button,
  Callout,
  CurrencyField,
  DateInput,
  Drawer,
  FormFooter,
  FormGrid,
  FormSection,
  MoneyInput,
  Select,
  TextInput,
} from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import type { CatalogAccount, CatalogParty, LoadResult } from "../catalog/types.js";
import { ChecksReceivableLoader } from "../checks/ChecksReceivableBox.js";
import { loadChecks } from "../checks/load.js";
import type { ReceivedCheckRow } from "../checks/types.js";
import { usdMinorFromArsAtRate } from "../money/blue-dollar.js";
import { formatArsMinor, formatUsdMinor } from "../money/format-ars.js";
import { parseBlueRate } from "../money/parse-blue-rate.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import {
  Ledger,
  OpeningTable,
  PartnerDebtTable,
  ReimbursementTable,
  TransferTable,
  WithdrawalTable,
} from "./MovementTables.js";
import {
  loadOpenings,
  loadPartnerDebts,
  loadReimbursements,
  loadTransfers,
  loadTreasuryAccounts,
  loadTreasuryPartners,
  loadTreasurySession,
  loadWithdrawals,
  recordOpening,
  recordReimbursement,
  recordTransfer,
  recordWithdrawal,
  type ReimbursementOutcome,
  type TreasuryOutcome,
} from "./load.js";
import type {
  OpeningInput,
  OpeningRow,
  PartnerDebtRow,
  ReimbursementInput,
  ReimbursementRow,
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
  loadPartnerDebts?: () => Promise<LoadResult<PartnerDebtRow[]>>;
  loadReimbursements?: () => Promise<LoadResult<ReimbursementRow[]>>;
  loadPartners?: () => Promise<LoadResult<CatalogParty[]>>;
  loadAccounts?: () => Promise<LoadResult<CatalogAccount[]>>;
  session?: () => Promise<TreasurySession>;
  recordOpening?: typeof recordOpening;
  recordWithdrawal?: typeof recordWithdrawal;
  recordTransfer?: typeof recordTransfer;
  recordReimbursement?: typeof recordReimbursement;
  focus?: "all" | "opening" | "withdrawal" | "transfer" | "reimbursement" | "movements";
  layout?: "inline" | "drawers";
  initialDrawer?: string | null;
  loadChecks?: () => Promise<LoadResult<ReceivedCheckRow[]>>;
}

export function TreasuryPanel({
  loadOpenings: readOpenings = loadOpenings,
  loadWithdrawals: readWithdrawals = loadWithdrawals,
  loadTransfers: readTransfers = loadTransfers,
  loadPartnerDebts: readPartnerDebts = loadPartnerDebts,
  loadReimbursements: readReimbursements = loadReimbursements,
  loadPartners: readPartners = loadTreasuryPartners,
  loadAccounts: readAccounts = loadTreasuryAccounts,
  session = loadTreasurySession,
  recordOpening: saveOpening = recordOpening,
  recordWithdrawal: saveWithdrawal = recordWithdrawal,
  recordTransfer: saveTransfer = recordTransfer,
  recordReimbursement: saveReimbursement = recordReimbursement,
  focus = "all",
  layout = "inline",
  initialDrawer = null,
  loadChecks: readChecks = () => loadChecks("in_portfolio"),
}: TreasuryPanelProps) {
  const [openings, setOpenings] = useState<LoadResult<OpeningRow[]> | undefined>();
  const [withdrawals, setWithdrawals] = useState<LoadResult<WithdrawalRow[]> | undefined>();
  const [transfers, setTransfers] = useState<LoadResult<TransferRow[]> | undefined>();
  const [debts, setDebts] = useState<LoadResult<PartnerDebtRow[]> | undefined>();
  const [reimbursements, setReimbursements] = useState<
    LoadResult<ReimbursementRow[]> | undefined
  >();
  const [partners, setPartners] = useState<LoadResult<CatalogParty[]> | undefined>();
  const [accounts, setAccounts] = useState<LoadResult<CatalogAccount[]> | undefined>();
  const [write, setWrite] = useState<TreasurySession>({ status: "hidden" });
  const [version, setVersion] = useState(0);
  const [drawer, setDrawer] = useState<DrawerKind | null>(
    isDrawerKind(initialDrawer) ? initialDrawer : null,
  );
  const toast = useToast();

  useEffect(() => {
    let active = true;
    void Promise.all([
      readOpenings(),
      readWithdrawals(),
      readTransfers(),
      readPartners(),
      readAccounts(),
      readPartnerDebts(),
      readReimbursements(),
    ]).then(
      ([
        nextOpenings,
        nextWithdrawals,
        nextTransfers,
        nextPartners,
        nextAccounts,
        nextDebts,
        nextReimbursements,
      ]) => {
        if (!active) {
          return;
        }
        setOpenings(nextOpenings);
        setWithdrawals(nextWithdrawals);
        setTransfers(nextTransfers);
        setPartners(nextPartners);
        setAccounts(nextAccounts);
        setDebts(nextDebts);
        setReimbursements(nextReimbursements);
      },
    );
    return () => {
      active = false;
    };
  }, [
    readOpenings,
    readWithdrawals,
    readTransfers,
    readPartners,
    readAccounts,
    readPartnerDebts,
    readReimbursements,
    version,
  ]);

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

  const reload = () => setVersion((current) => current + 1);
  const savedInDrawer = (message: string) => {
    reload();
    setDrawer(null);
    toast(message);
  };
  const shows = (kind: "opening" | "withdrawal" | "transfer" | "reimbursement") =>
    focus === "all" || focus === kind;
  /** Socios shows the partner debt next to withdrawals; the reimbursement lives there too. */
  const showsDebts = focus === "all" || focus === "withdrawal" || focus === "reimbursement";
  const debtRows = debts?.status === "ok" ? debts.data : [];

  const openingForm = (onSaved: (message: string) => void) =>
    canWrite && ready !== undefined ? (
      <OpeningForm
        accounts={money}
        submit={(input) => saveOpening(ready.csrfToken, input)}
        onSaved={onSaved}
      />
    ) : null;
  const withdrawalForm = (onSaved: (message: string) => void) =>
    canWrite && ready !== undefined ? (
      <WithdrawalForm
        accounts={money}
        partners={partnerRows.filter((party) => party.status === "active")}
        submit={(input) => saveWithdrawal(ready.csrfToken, input)}
        onSaved={onSaved}
      />
    ) : null;
  const reimbursementForm = (onSaved: (message: string) => void) =>
    canWrite && ready !== undefined ? (
      <ReimbursementForm
        accounts={money}
        debts={debtRows}
        submit={(input) => saveReimbursement(ready.csrfToken, input)}
        onSaved={onSaved}
      />
    ) : null;
  const transferForm = (onSaved: (message: string) => void) =>
    canWrite && ready !== undefined ? (
      <TransferForm
        accounts={money}
        submit={(input) => saveTransfer(ready.csrfToken, input)}
        onSaved={onSaved}
      />
    ) : null;

  return (
    <section className="grid gap-5" aria-label="Movimientos de caja">
      <ChecksReceivableLoader load={readChecks} />
      {layout === "drawers" && canWrite && focus !== "movements" ? (
        <div className="flex flex-wrap justify-end gap-2">
          {shows("opening") ? (
            <Button icon={Plus} onClick={() => setDrawer("opening")}>
              Saldo inicial
            </Button>
          ) : null}
          {shows("withdrawal") ? (
            <Button icon={HandCoins} onClick={() => setDrawer("withdrawal")}>
              Registrar retiro
            </Button>
          ) : null}
          {showsDebts ? (
            <Button icon={Undo2} onClick={() => setDrawer("reimbursement")}>
              Registrar reembolso
            </Button>
          ) : null}
          {shows("transfer") ? (
            <Button icon={ArrowLeftRight} onClick={() => setDrawer("transfer")}>
              Transferir
            </Button>
          ) : null}
        </div>
      ) : null}
      {layout === "inline" && shows("opening") ? openingForm(reload) : null}
      {layout === "inline" && shows("withdrawal") ? withdrawalForm(reload) : null}
      {layout === "inline" && showsDebts ? reimbursementForm(reload) : null}
      {layout === "inline" && shows("transfer") ? transferForm(reload) : null}
      <Drawer
        open={layout === "drawers" && drawer === "opening"}
        title="Saldo inicial"
        description="Lo que había en la cuenta a la fecha de corte. No es un ingreso del período."
        onClose={() => setDrawer(null)}
      >
        {openingForm(savedInDrawer)}
      </Drawer>
      <Drawer
        open={layout === "drawers" && drawer === "withdrawal"}
        title="Registrar retiro"
        description="El retiro de un socio sale de la caja y no es un gasto."
        onClose={() => setDrawer(null)}
      >
        {withdrawalForm(savedInDrawer)}
      </Drawer>
      <Drawer
        open={layout === "drawers" && drawer === "reimbursement"}
        title="Registrar reembolso"
        description="Devuelve a un socio un gasto que pagó de su bolsillo. Sale de caja y baja la deuda. No es un gasto nuevo."
        onClose={() => setDrawer(null)}
      >
        {reimbursementForm(savedInDrawer)}
      </Drawer>
      <Drawer
        open={layout === "drawers" && drawer === "transfer"}
        title="Transferir"
        description="Mueve dinero entre dos cuentas propias. No cambia la caja total."
        onClose={() => setDrawer(null)}
      >
        {transferForm(savedInDrawer)}
      </Drawer>
      {focus === "movements" ? <Ledger accounts={accountRows} /> : null}
      {shows("opening") ? <OpeningTable rows={openings} accounts={accountRows} /> : null}
      {shows("withdrawal") ? (
        <WithdrawalTable rows={withdrawals} accounts={accountRows} partners={partnerRows} />
      ) : null}
      {showsDebts ? <PartnerDebtTable rows={debts} /> : null}
      {showsDebts ? <ReimbursementTable rows={reimbursements} /> : null}
      {shows("transfer") ? <TransferTable rows={transfers} accounts={accountRows} /> : null}
      {focus === "opening" ? (
        <p className="hint">
          La fecha de corte la elegís al cargarlo. El saldo inicial no es un ingreso del período.
        </p>
      ) : null}
      {focus === "withdrawal" ? (
        <p className="hint">El retiro no es un gasto. Los aportes de capital no se cargan acá.</p>
      ) : null}
      {focus === "transfer" ? (
        <p className="hint">La transferencia no incluye comisiones del banco.</p>
      ) : null}
    </section>
  );
}

type DrawerKind = "opening" | "withdrawal" | "transfer" | "reimbursement";

function isDrawerKind(value: string | null): value is DrawerKind {
  return (
    value === "opening" ||
    value === "withdrawal" ||
    value === "transfer" ||
    value === "reimbursement"
  );
}

function ReimbursementForm({
  accounts,
  debts,
  submit,
  onSaved,
}: {
  accounts: CatalogAccount[];
  debts: PartnerDebtRow[];
  submit: (input: ReimbursementInput) => Promise<ReimbursementOutcome>;
  onSaved: (message: string) => void;
}) {
  const owed = debts.filter((row) => BigInt(row.outstandingMinor) > 0n);
  const [partnerId, setPartnerId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [reimbursedOn, setReimbursedOn] = useState(today);
  const [note, setNote] = useState("");
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const currentSignature = [partnerId, accountId, amount, reimbursedOn, note].join("\n");
  if (currentSignature !== signature) {
    setSignature(currentSignature);
    setCommand(newCommand());
  }
  const chosen = owed.find((row) => row.partnerPartyId === partnerId);

  /** Choosing the partner prefills the amount with what the company still owes them. */
  const choosePartner = (id: string) => {
    setPartnerId(id);
    const row = owed.find((item) => item.partnerPartyId === id);
    setAmount(row === undefined ? "" : formatArsMinor(row.outstandingMinor).replace("$ ", ""));
  };

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const amountMinor = parseArsToMinor(amount);
        if (pending || partnerId === "" || accountId === "" || amountMinor === undefined) {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          reimbursementId: command.id,
          idempotencyKey: command.idempotencyKey,
          partnerPartyId: partnerId,
          financialAccountId: accountId,
          amountMinor,
          reimbursedOn,
          currency: "ARS",
          ...(note.trim() === "" ? {} : { note: note.trim() }),
        }).then((result) => {
          setPending(false);
          if (result.outcome === "ok") {
            setPartnerId("");
            setAccountId("");
            setAmount("");
            setNote("");
            setMessage("Reembolso guardado. Si lo reenviás igual, no se duplica.");
            onSaved("Reembolso guardado.");
            return;
          }
          setMessage(result.message ?? outcomeMessage(result.outcome));
        });
      }}
    >
      <fieldset>
        <legend>Reembolso a socio</legend>
        <FormSection title="Quién y de dónde">
          <Select
            label="Socio"
            placeholder="Elegí un socio"
            value={partnerId}
            searchable={owed.length > 5}
            emptyMessage="No hay socios con gastos pendientes de reembolso."
            options={owed.map((row) => ({
              value: row.partnerPartyId,
              label: row.partnerName,
              description: `Debe ${formatArsMinor(row.outstandingMinor)}`,
            }))}
            onChange={choosePartner}
          />
          <AccountSelect
            label="Cuenta"
            value={accountId}
            accounts={accounts}
            onChange={setAccountId}
          />
        </FormSection>
        <FormSection title="Importe">
          <FormGrid>
            <MoneyInput
              label="Importe"
              currency="ARS"
              value={amount}
              placeholder="0,00"
              hint={
                chosen === undefined
                  ? undefined
                  : `Saldo pendiente: ${formatArsMinor(chosen.outstandingMinor)}`
              }
              onChange={(event) => setAmount(event.target.value)}
            />
            <DateInput
              label="Fecha"
              value={reimbursedOn}
              onChange={(event) => setReimbursedOn(event.target.value)}
            />
          </FormGrid>
          <TextInput
            label="Nota"
            value={note}
            placeholder="Opcional"
            onChange={(event) => setNote(event.target.value)}
          />
        </FormSection>
        <FormFooter message={message}>
          <Button type="submit" pending={pending}>
            Registrar reembolso
          </Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}

function OpeningForm({
  accounts,
  submit,
  onSaved,
}: {
  accounts: CatalogAccount[];
  submit: (input: OpeningInput) => Promise<TreasuryOutcome>;
  onSaved: (message: string) => void;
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
      className="form"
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
            onSaved("Saldo inicial guardado.");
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
        <FormGrid>
          <MoneyInput
            label="Importe"
            currency={currency}
            value={amount}
            placeholder="0,00"
            onChange={(event) => setAmount(event.target.value)}
          />
          <DateInput
            label="Fecha de corte"
            value={balanceDate}
            onChange={(event) => setBalanceDate(event.target.value)}
          />
        </FormGrid>
        <CurrencyField value={currency} onChange={setCurrency} />
        <TextInput
          label="Procedencia"
          value={provenance}
          placeholder="Ej.: arqueo de caja, extracto bancario"
          onChange={(event) => setProvenance(event.target.value)}
        />
        <FormFooter message={message}>
          <Button type="submit" pending={pending}>
            Cargar saldo
          </Button>
        </FormFooter>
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
  onSaved: (message: string) => void;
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
      className="form"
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
            onSaved("Retiro guardado.");
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Retiro de socio</legend>
        <FormSection title="Quién y de dónde">
          <Select
            label="Socio"
            placeholder="Elegí un socio"
            value={partnerId}
            searchable={partners.length > 5}
            emptyMessage="No hay socios activos. Se cargan en Configuración."
            options={partners.map((party) => ({ value: party.partyId, label: party.displayName }))}
            onChange={setPartnerId}
          />
          <AccountSelect
            label="Cuenta"
            value={accountId}
            accounts={accounts}
            onChange={setAccountId}
          />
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
            <DateInput
              label="Fecha"
              value={withdrawalDate}
              onChange={(event) => setWithdrawalDate(event.target.value)}
            />
          </FormGrid>
          <CurrencyField value={currency} onChange={setCurrency} />
          <FormGrid>
            <TextInput
              label="Referencia"
              value={reference}
              placeholder="Opcional"
              onChange={(event) => setReference(event.target.value)}
            />
            <TextInput
              label="Cotización dólar blue"
              value={blueRate}
              inputMode="decimal"
              placeholder="Ej.: 1.450"
              onChange={(event) => setBlueRate(event.target.value)}
            />
          </FormGrid>
        </FormSection>
        <FormFooter
          message={message}
          summary={
            <Callout icon={DollarSign}>
              <p className="font-medium">{usdPreview(amount, blueRate)}</p>
            </Callout>
          }
        >
          <Button type="submit" pending={pending}>
            Registrar retiro
          </Button>
        </FormFooter>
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
  onSaved: (message: string) => void;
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
      className="form"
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
            onSaved("Transferencia guardada.");
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Transferir</legend>
        <FormSection title="Cuentas">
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
            <DateInput
              label="Fecha"
              value={transferDate}
              onChange={(event) => setTransferDate(event.target.value)}
            />
          </FormGrid>
          <CurrencyField value={currency} onChange={setCurrency} />
          <TextInput
            label="Referencia"
            value={reference}
            placeholder="Opcional"
            onChange={(event) => setReference(event.target.value)}
          />
        </FormSection>
        <FormFooter message={message}>
          <Button type="submit" pending={pending}>
            Transferir
          </Button>
        </FormFooter>
      </fieldset>
    </form>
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
    <Select
      label={label}
      placeholder="Elegí una cuenta"
      value={value}
      emptyMessage="No hay cuentas de banco o efectivo activas."
      options={accounts.map((account) => ({
        value: account.accountId,
        label: account.name,
        description: account.kind === "bank" ? "Banco" : "Efectivo",
        icon: account.kind === "bank" ? Landmark : Wallet,
      }))}
      onChange={onChange}
    />
  );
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
