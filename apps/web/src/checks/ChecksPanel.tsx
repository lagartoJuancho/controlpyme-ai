import { useEffect, useState } from "react";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogAccount, LoadResult } from "../catalog/types.js";
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  Notice,
  Table,
  Tabs,
  Td,
  Th,
} from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import { argentinaToday, formatDay } from "../dashboard/range.js";
import { formatArsMinor } from "../money/format-ars.js";
import { CHECK_STATUS_LABEL, CHECK_STATUS_TONE, WITHHOLDING_LABEL } from "./labels.js";
import {
  bounceCheck,
  clearCheck,
  depositCheck,
  loadCheckAccounts,
  loadCheckSession,
  loadChecks,
} from "./load.js";
import type {
  BounceInput,
  CheckOutcome,
  CheckSession,
  CheckStatus,
  ClearInput,
  DepositInput,
  ReceivedCheckRow,
} from "./types.js";

const FILTERS = [
  { id: "all", label: "Todos" },
  { id: "in_portfolio", label: "En cartera" },
  { id: "deposited", label: "Depositados" },
  { id: "cleared", label: "Acreditados" },
  { id: "bounced", label: "Rechazados" },
];

type ActionKind = "deposit" | "clear" | "bounce";

const ACTION = {
  deposit: { title: "Depositar cheque", confirm: "Confirmar depósito", done: "Cheque depositado." },
  clear: {
    title: "Acreditar cheque",
    confirm: "Confirmar acreditación",
    done: "Cheque acreditado. Ya entró en la caja.",
  },
  bounce: { title: "Rechazar cheque", confirm: "Confirmar rechazo", done: "Cheque rechazado." },
} as const;

interface ChecksPanelProps {
  loadChecks?: (status: CheckStatus | "") => Promise<LoadResult<ReceivedCheckRow[]>>;
  loadAccounts?: () => Promise<LoadResult<CatalogAccount[]>>;
  session?: () => Promise<CheckSession>;
  deposit?: (csrfToken: string, input: DepositInput) => Promise<CheckOutcome>;
  clear?: (csrfToken: string, input: ClearInput) => Promise<CheckOutcome>;
  bounce?: (csrfToken: string, input: BounceInput) => Promise<CheckOutcome>;
}

export function ChecksPanel({
  loadChecks: readChecks = loadChecks,
  loadAccounts: readAccounts = loadCheckAccounts,
  session = loadCheckSession,
  deposit: saveDeposit = depositCheck,
  clear: saveClear = clearCheck,
  bounce: saveBounce = bounceCheck,
}: ChecksPanelProps) {
  const [rows, setRows] = useState<LoadResult<ReceivedCheckRow[]> | undefined>();
  const [accounts, setAccounts] = useState<LoadResult<CatalogAccount[]> | undefined>();
  const [write, setWrite] = useState<CheckSession>({ status: "hidden" });
  const [status, setStatus] = useState<CheckStatus | "">("");
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<{ kind: ActionKind; row: ReceivedCheckRow } | null>(
    null,
  );
  const toast = useToast();

  useEffect(() => {
    let active = true;
    void Promise.all([readChecks(status), readAccounts(), session()]).then(
      ([nextRows, nextAccounts, nextSession]) => {
        if (!active) {
          return;
        }
        setRows(nextRows);
        setAccounts(nextAccounts);
        setWrite(nextSession);
      },
    );
    return () => {
      active = false;
    };
  }, [readChecks, readAccounts, session, status, version]);

  const canWrite =
    write.status === "ready" && (write.role === "ADMIN" || write.role === "OPERATOR");
  const csrfToken = write.status === "ready" ? write.csrfToken : "";
  const banks =
    accounts?.status === "ok"
      ? accounts.data.filter(
          (account) =>
            account.status === "active" &&
            account.kind === "bank" &&
            account.movesCash &&
            account.currency === "ARS",
        )
      : [];

  return (
    <section className="grid gap-4" aria-label="Cheques">
      <p className="hint">
        Cheques recibidos en cartera. Entran en la caja recién cuando se acreditan.
      </p>
      <Tabs
        label="Estado del cheque"
        value={status === "" ? "all" : status}
        onChange={(id) => setStatus(id === "all" ? "" : (id as CheckStatus))}
        tabs={FILTERS}
      />
      {rows === undefined ? (
        <Notice>Cargando cheques…</Notice>
      ) : rows.status !== "ok" ? (
        <Notice>{loadMessage(rows)}</Notice>
      ) : rows.data.length === 0 ? (
        <EmptyState title="No hay cheques." />
      ) : (
        <Table label="Cheques">
          <thead>
            <tr>
              <Th>Cheque</Th>
              <Th>Vence</Th>
              <Th>Venta</Th>
              <Th>Vendedor</Th>
              <Th>Estado</Th>
              <Th numeric>Importe</Th>
              <Th numeric>Retención</Th>
              <Th numeric>Cancela CxC</Th>
              {canWrite ? <Th>Acción</Th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.data.map((row) => (
              <tr key={row.checkId}>
                <Td>
                  {row.checkNumber} · {row.issuerBank}
                </Td>
                <Td className="whitespace-nowrap">{formatDay(row.dueDate)}</Td>
                <Td className="min-w-40">
                  {row.saleLabel} · {row.customerName}
                </Td>
                <Td>{row.sellerName}</Td>
                <Td className="whitespace-nowrap">
                  <Badge tone={CHECK_STATUS_TONE[row.status]}>
                    {CHECK_STATUS_LABEL[row.status]}
                  </Badge>
                </Td>
                <Td numeric>{formatArsMinor(row.amountMinor)}</Td>
                <Td numeric>
                  {formatArsMinor(row.withholdingAmountMinor)}
                  {row.withholdingKind === null ? "" : ` ${WITHHOLDING_LABEL[row.withholdingKind]}`}
                </Td>
                <Td numeric>{formatArsMinor(row.receivableAppliedAmountMinor)}</Td>
                {canWrite ? (
                  <Td>
                    <div className="flex gap-2">
                      {row.status === "in_portfolio" ? (
                        <Button
                          variant="secondary"
                          onClick={() => setSelected({ kind: "deposit", row })}
                        >
                          Depositar
                        </Button>
                      ) : null}
                      {row.status === "deposited" ? (
                        <Button onClick={() => setSelected({ kind: "clear", row })}>
                          Acreditar
                        </Button>
                      ) : null}
                      {row.status === "in_portfolio" || row.status === "deposited" ? (
                        <Button
                          variant="danger"
                          onClick={() => setSelected({ kind: "bounce", row })}
                        >
                          Rechazar
                        </Button>
                      ) : null}
                    </div>
                  </Td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Drawer
        open={selected !== null}
        title={selected === null ? "" : ACTION[selected.kind].title}
        onClose={() => setSelected(null)}
      >
        {selected === null ? null : (
          <CheckActionForm
            key={`${selected.kind}:${selected.row.checkId}`}
            kind={selected.kind}
            row={selected.row}
            banks={banks}
            submit={(idempotencyKey, date, financialAccountId) => {
              const base = { checkId: selected.row.checkId, idempotencyKey };
              if (selected.kind === "deposit") {
                return saveDeposit(csrfToken, { ...base, depositDate: date });
              }
              if (selected.kind === "clear") {
                return saveClear(csrfToken, { ...base, financialAccountId, clearDate: date });
              }
              return saveBounce(csrfToken, { ...base, bounceDate: date });
            }}
            onSaved={() => {
              toast(ACTION[selected.kind].done);
              setSelected(null);
              setVersion((value) => value + 1);
            }}
          />
        )}
      </Drawer>
    </section>
  );
}

function CheckActionForm({
  kind,
  row,
  banks,
  submit,
  onSaved,
}: {
  kind: ActionKind;
  row: ReceivedCheckRow;
  banks: readonly CatalogAccount[];
  submit: (
    idempotencyKey: string,
    date: string,
    financialAccountId: string,
  ) => Promise<CheckOutcome>;
  onSaved: () => void;
}) {
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState(argentinaToday);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const current = `${accountId}\n${date}`;
  if (current !== signature) {
    setSignature(current);
    setIdempotencyKey(crypto.randomUUID());
  }

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || date === "" || (kind === "clear" && accountId === "")) {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit(idempotencyKey, date, accountId).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            onSaved();
            return;
          }
          setMessage(outcome === "invalid" ? "Revisá los datos." : "No se pudo guardar.");
        });
      }}
    >
      <fieldset>
        <legend>{ACTION[kind].title}</legend>
        <p className="text-sm">
          Cheque {row.checkNumber} · {row.issuerBank} ·{" "}
          <span className="whitespace-nowrap">{formatArsMinor(row.amountMinor)}</span>
        </p>
        {kind === "clear" ? (
          <label>
            Cuenta para acreditar
            <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              <option value="">Elegí un banco</option>
              {banks.map((account) => (
                <option key={account.accountId} value={account.accountId}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label>
          Fecha
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <div className="form-footer">
          <Button
            type="submit"
            variant={kind === "bounce" ? "danger" : "primary"}
            disabled={pending || (kind === "clear" && accountId === "")}
          >
            {ACTION[kind].confirm}
          </Button>
          {message === undefined ? null : <p className="form-message">{message}</p>}
        </div>
      </fieldset>
    </form>
  );
}
