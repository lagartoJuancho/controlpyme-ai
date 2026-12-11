import { BadgeCheck, Landmark, ScrollText, Undo2, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogAccount, LoadResult } from "../catalog/types.js";
import {
  Badge,
  Button,
  ChoicePills,
  DateInput,
  Drawer,
  EmptyState,
  FilterBar,
  FormFooter,
  IconButton,
  Notice,
  RowActions,
  Select,
  Table,
  Td,
  Th,
  Truncate,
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
  { value: "all", label: "Todos" },
  { value: "in_portfolio", label: "En cartera" },
  { value: "deposited", label: "Depositados" },
  { value: "cleared", label: "Acreditados" },
  { value: "bounced", label: "Rechazados" },
];

type ActionKind = "deposit" | "clear" | "bounce";

const ACTION = {
  deposit: {
    title: "Depositar cheque",
    description: "El cheque pasa a depositado. Todavía no entra en la caja.",
    confirm: "Confirmar depósito",
    done: "Cheque depositado.",
  },
  clear: {
    title: "Acreditar cheque",
    description: "El banco ya lo acreditó: el importe entra en la caja de esa cuenta.",
    confirm: "Confirmar acreditación",
    done: "Cheque acreditado. Ya entró en la caja.",
  },
  bounce: {
    title: "Rechazar cheque",
    description: "El cheque queda registrado como rechazado. No entra en la caja.",
    confirm: "Confirmar rechazo",
    done: "Cheque rechazado.",
  },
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
      <FilterBar trailing={<p className="hint">Entran en la caja recién cuando se acreditan.</p>}>
        <ChoicePills
          aria-label="Estado del cheque"
          size="sm"
          value={status === "" ? "all" : status}
          onChange={(id) => setStatus(id === "all" ? "" : (id as CheckStatus))}
          options={FILTERS}
        />
      </FilterBar>
      {rows === undefined ? (
        <Notice>Cargando cheques…</Notice>
      ) : rows.status !== "ok" ? (
        <Notice>{loadMessage(rows)}</Notice>
      ) : rows.data.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="No hay cheques."
          detail="Los cheques aparecen cuando se registra un cobro con medio Cheque."
        />
      ) : (
        <Table label="Cheques" compact>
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
              {canWrite ? <Th className="w-28 !text-right">Acciones</Th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.data.map((row) => (
              <tr key={row.checkId}>
                <Td className="whitespace-nowrap">
                  <span className="font-medium">{row.checkNumber}</span>
                  <span className="text-ink-3"> · {row.issuerBank}</span>
                </Td>
                <Td className="whitespace-nowrap">{formatDay(row.dueDate)}</Td>
                <Td>
                  <Truncate
                    text={`${row.saleLabel} · ${row.customerName}`}
                    className="max-w-40 min-[1440px]:max-w-64"
                  />
                </Td>
                <Td>{row.sellerName}</Td>
                <Td className="whitespace-nowrap">
                  <Badge tone={CHECK_STATUS_TONE[row.status]}>
                    {CHECK_STATUS_LABEL[row.status]}
                  </Badge>
                </Td>
                <Td numeric className="font-semibold">
                  {formatArsMinor(row.amountMinor)}
                </Td>
                <Td numeric>
                  {formatArsMinor(row.withholdingAmountMinor)}
                  {row.withholdingKind === null ? "" : ` ${WITHHOLDING_LABEL[row.withholdingKind]}`}
                </Td>
                <Td numeric>{formatArsMinor(row.receivableAppliedAmountMinor)}</Td>
                {canWrite ? (
                  <Td>
                    <RowActions>
                      {row.status === "in_portfolio" ? (
                        <IconButton
                          label="Depositar"
                          icon={Landmark}
                          tone="primary"
                          onClick={() => setSelected({ kind: "deposit", row })}
                        />
                      ) : null}
                      {row.status === "deposited" ? (
                        <IconButton
                          label="Acreditar"
                          icon={BadgeCheck}
                          tone="primary"
                          onClick={() => setSelected({ kind: "clear", row })}
                        />
                      ) : null}
                      {row.status === "in_portfolio" || row.status === "deposited" ? (
                        <IconButton
                          label="Rechazar"
                          icon={XCircle}
                          tone="danger"
                          onClick={() => setSelected({ kind: "bounce", row })}
                        />
                      ) : null}
                    </RowActions>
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
        description={selected === null ? undefined : ACTION[selected.kind].description}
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
        <div className="flex items-center justify-between gap-4 rounded-xl border border-line-soft bg-surface-sunken px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink-3"
            >
              <ScrollText size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-body font-semibold text-ink">Cheque {row.checkNumber}</p>
              <p className="truncate text-body-sm text-ink-3">
                {row.issuerBank} · vence {formatDay(row.dueDate)}
              </p>
            </div>
          </div>
          <p className="amount text-title font-semibold whitespace-nowrap text-ink">
            {formatArsMinor(row.amountMinor)}
          </p>
        </div>
        {kind === "clear" ? (
          <Select
            label="Cuenta para acreditar"
            placeholder="Elegí un banco"
            value={accountId}
            emptyMessage="No hay cuentas bancarias en pesos activas."
            options={banks.map((account) => ({
              value: account.accountId,
              label: account.name,
              icon: Landmark,
            }))}
            onChange={setAccountId}
          />
        ) : null}
        <DateInput label="Fecha" value={date} onChange={(event) => setDate(event.target.value)} />
        <FormFooter message={message}>
          <Button
            type="submit"
            variant={kind === "bounce" ? "danger" : "primary"}
            icon={kind === "bounce" ? Undo2 : undefined}
            pending={pending}
            disabled={kind === "clear" && accountId === ""}
          >
            {ACTION[kind].confirm}
          </Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}
