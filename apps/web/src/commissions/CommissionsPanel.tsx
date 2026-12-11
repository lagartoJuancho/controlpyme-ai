import { Check, Pencil, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Button,
  Drawer,
  EmptyState,
  IconButton,
  Notice,
  PageHeader,
  RowActions,
  SectionHeader,
  Table,
  Tabs,
  Td,
  Th,
  Truncate,
} from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogAccount, LoadResult } from "../catalog/types.js";
import { argentinaToday, formatDay } from "../dashboard/range.js";
import { formatArsMinor } from "../money/format-ars.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import {
  loadCommissionAccounts,
  loadCommissionSession,
  loadCommissionPayments,
  loadSaleCommissions,
  loadSellerRates,
  type ListedCommissionPayment,
  recordCommissionPayment,
  setSellerRate,
} from "./load.js";
import type {
  CommissionOutcome,
  CommissionSession,
  PaymentInput,
  RateInput,
  SaleCommission,
  SellerRate,
} from "./types.js";

const PERCENT = /^(?:100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/;
const PERCENT_HELP = "Revisá el porcentaje. Va de 0 a 100, con hasta dos decimales.";

interface CommissionsPanelProps {
  loadRates?: () => Promise<LoadResult<SellerRate[]>>;
  loadCommissions?: () => Promise<LoadResult<SaleCommission[]>>;
  loadAccounts?: () => Promise<LoadResult<CatalogAccount[]>>;
  session?: () => Promise<CommissionSession>;
  saveRate?: (csrfToken: string, input: RateInput) => Promise<CommissionOutcome>;
  savePayment?: (csrfToken: string, input: PaymentInput) => Promise<CommissionOutcome>;
  mode?: "all" | "operations" | "rates";
}

export function CommissionsPanel({
  loadRates: readRates = loadSellerRates,
  loadCommissions: readCommissions = loadSaleCommissions,
  loadAccounts: readAccounts = loadCommissionAccounts,
  session = loadCommissionSession,
  saveRate = setSellerRate,
  savePayment = recordCommissionPayment,
  mode = "all",
}: CommissionsPanelProps) {
  const [rates, setRates] = useState<LoadResult<SellerRate[]> | undefined>();
  const [commissions, setCommissions] = useState<LoadResult<SaleCommission[]> | undefined>();
  const [accounts, setAccounts] = useState<LoadResult<CatalogAccount[]> | undefined>();
  const [write, setWrite] = useState<CommissionSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState<"devengadas" | "pagos">("devengadas");
  const [payOpen, setPayOpen] = useState(false);
  const toast = useToast();

  useEffect(() => {
    let active = true;
    void Promise.all([readRates(), readCommissions(), readAccounts(), session()]).then(
      ([nextRates, nextCommissions, nextAccounts, nextSession]) => {
        if (!active) {
          return;
        }
        setRates(nextRates);
        setCommissions(nextCommissions);
        setAccounts(nextAccounts);
        setWrite(nextSession);
      },
    );
    return () => {
      active = false;
    };
  }, [readRates, readCommissions, readAccounts, session, version]);

  const canWrite =
    write.status === "ready" && (write.role === "ADMIN" || write.role === "OPERATOR");
  const payableAccounts =
    accounts?.status === "ok"
      ? accounts.data.filter(
          (account) =>
            account.status === "active" &&
            account.movesCash &&
            account.currency === "ARS" &&
            (account.kind === "bank" || account.kind === "cash"),
        )
      : [];
  const pending =
    commissions?.status === "ok"
      ? commissions.data.filter((row) => row.pendingAmountMinor !== "0")
      : [];
  const reload = () => setVersion((value) => value + 1);
  const payButton =
    mode === "operations" && canWrite && pending.length > 0 ? (
      <Button onClick={() => setPayOpen(true)}>Registrar pago</Button>
    ) : undefined;

  return (
    <div className="grid gap-4">
      {mode === "rates" ? null : (
        <PageHeader
          title="Comisiones"
          description="Comisiones de vendedores sobre el neto de la venta confirmada, sin IVA. El porcentaje queda guardado en la venta."
          {...(payButton === undefined ? {} : { actions: payButton })}
        />
      )}
      {mode === "operations" ? (
        <Tabs
          label="Comisiones"
          value={tab}
          onChange={(id) => setTab(id === "pagos" ? "pagos" : "devengadas")}
          tabs={[
            { id: "devengadas", label: "Devengadas" },
            { id: "pagos", label: "Pagos" },
          ]}
        />
      ) : null}
      {rates === undefined || commissions === undefined ? (
        <Notice>Cargando comisiones…</Notice>
      ) : null}
      {rates !== undefined && rates.status !== "ok" ? <Notice>{loadMessage(rates)}</Notice> : null}
      {mode !== "rates" && commissions !== undefined && commissions.status !== "ok" ? (
        <Notice>{loadMessage(commissions)}</Notice>
      ) : null}
      {mode === "operations" && write.status === "ready" && write.role === "ADMIN" ? (
        <p className="hint">
          El porcentaje de cada vendedor se configura en{" "}
          <a className="font-semibold text-[#5B44DA]" href="/configuracion?seccion=vendedores">
            Configuración
          </a>
          .
        </p>
      ) : null}
      {mode !== "operations" && rates?.status === "ok" ? (
        <section aria-label="Porcentajes">
          <SectionHeader title="Porcentaje por vendedor" />
          <Table label="Porcentaje por vendedor">
            <thead>
              <tr>
                <Th>Vendedor</Th>
                <Th>Porcentaje</Th>
                {mode === "rates" && canWrite ? <Th className="w-24 !text-right">Acción</Th> : null}
              </tr>
            </thead>
            <tbody>
              {rates.data.map((rate) =>
                mode === "rates" && canWrite && write.status === "ready" ? (
                  <EditableRate
                    key={rate.sellerPartyId}
                    rate={rate}
                    csrfToken={write.csrfToken}
                    save={saveRate}
                    onSaved={(message) => {
                      toast(message);
                      reload();
                    }}
                  />
                ) : (
                  <tr key={rate.sellerPartyId}>
                    <Td>{rate.displayName}</Td>
                    <Td>{rate.commissionPercent}%</Td>
                  </tr>
                ),
              )}
            </tbody>
          </Table>
          {mode === "rates" ? (
            <p className="hint mt-2">
              El cambio vale para las ventas que se confirmen desde ahora. Las ya confirmadas no
              cambian.
            </p>
          ) : null}
          {mode === "all" && canWrite && write.status === "ready" ? (
            <div className="mt-3">
              <RateForm
                rates={rates.data}
                csrfToken={write.csrfToken}
                save={saveRate}
                onSaved={reload}
              />
            </div>
          ) : null}
        </section>
      ) : null}
      {mode !== "rates" && commissions?.status === "ok" ? (
        mode === "operations" && tab === "pagos" ? (
          <PaidCommissions rows={commissions.data} />
        ) : (
          <section aria-label="Devengadas" className="grid gap-4">
            {commissions.data.length === 0 ? (
              <EmptyState title="No hay comisiones devengadas." />
            ) : (
              <Table label="Devengadas" compact>
                <thead>
                  <tr>
                    <Th>Fecha</Th>
                    <Th>Venta</Th>
                    <Th>Vendedor</Th>
                    <Th numeric>Neto</Th>
                    <Th numeric>%</Th>
                    <Th numeric>Devengada</Th>
                    <Th numeric>Pagada</Th>
                    <Th numeric>Pendiente</Th>
                  </tr>
                </thead>
                <tbody>
                  {commissions.data.map((row) => (
                    <tr key={row.saleCommissionId}>
                      <Td className="whitespace-nowrap">{formatDay(row.saleDate)}</Td>
                      <Td>
                        <Truncate
                          text={row.description}
                          className="max-w-24 min-[1440px]:max-w-48 2xl:max-w-72"
                        />
                      </Td>
                      <Td>
                        <Truncate
                          text={row.sellerName}
                          className="max-w-20 min-[1440px]:max-w-36"
                        />
                      </Td>
                      <Td numeric>{formatArsMinor(row.netAmountMinor)}</Td>
                      <Td numeric>{row.commissionPercent}%</Td>
                      <Td numeric>{formatArsMinor(row.accruedAmountMinor)}</Td>
                      <Td numeric>{formatArsMinor(row.paidAmountMinor)}</Td>
                      <Td numeric>{formatArsMinor(row.pendingAmountMinor)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            {mode === "all" && canWrite && write.status === "ready" && pending.length > 0 ? (
              <PaymentForm
                commissions={pending}
                accounts={payableAccounts}
                csrfToken={write.csrfToken}
                save={savePayment}
                onSaved={reload}
              />
            ) : null}
          </section>
        )
      ) : null}
      <Drawer open={payOpen} title="Registrar pago" onClose={() => setPayOpen(false)}>
        {canWrite && write.status === "ready" && pending.length > 0 ? (
          <PaymentForm
            commissions={pending}
            accounts={payableAccounts}
            csrfToken={write.csrfToken}
            save={savePayment}
            onSaved={(message) => {
              setPayOpen(false);
              toast(message);
              reload();
            }}
          />
        ) : null}
      </Drawer>
    </div>
  );
}

/** The API does not list commission payments yet, so this shows what is paid on each one. */
function PaidCommissions({ rows }: { rows: readonly SaleCommission[] }) {
  const paid = rows.filter((row) => row.paidAmountMinor !== "0");
  if (paid.length === 0) {
    return <EmptyState title="Todavía no hay comisiones pagadas." />;
  }
  return (
    <section aria-label="Pagos" className="grid gap-2">
      <Table label="Pagado por comisión" compact>
        <thead>
          <tr>
            <Th>Fecha de venta</Th>
            <Th>Venta</Th>
            <Th>Vendedor</Th>
            <Th numeric>Pagada</Th>
            <Th numeric>Pendiente</Th>
          </tr>
        </thead>
        <tbody>
          {paid.map((row) => (
            <tr key={row.saleCommissionId}>
              <Td className="whitespace-nowrap">{formatDay(row.saleDate)}</Td>
              <Td>
                <Truncate
                  text={row.description}
                  className="max-w-48 min-[1440px]:max-w-64 2xl:max-w-96"
                />
              </Td>
              <Td>
                <Truncate text={row.sellerName} className="max-w-40 2xl:max-w-56" />
              </Td>
              <Td numeric>{formatArsMinor(row.paidAmountMinor)}</Td>
              <Td numeric>{formatArsMinor(row.pendingAmountMinor)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <CommissionPaymentTable />
    </section>
  );
}

function CommissionPaymentTable() {
  const [rows, setRows] = useState<LoadResult<ListedCommissionPayment[]> | undefined>();
  useEffect(() => {
    let active = true;
    void loadCommissionPayments().then((next) => {
      if (active) {
        setRows(next);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  if (rows === undefined) {
    return <Notice>Cargando pagos de comisión…</Notice>;
  }
  if (rows.status !== "ok") {
    return <Notice>{loadMessage(rows)}</Notice>;
  }
  if (rows.data.length === 0) {
    return <EmptyState title="Todavía no hay pagos de comisión registrados." />;
  }
  return (
    <Table label="Pagos de comisión" compact>
      <thead>
        <tr>
          <Th>Fecha</Th>
          <Th>Vendedor</Th>
          <Th>Venta</Th>
          <Th>Cuenta</Th>
          <Th numeric>Monto</Th>
        </tr>
      </thead>
      <tbody>
        {rows.data.map((row) => (
          <tr key={row.paymentId}>
            <Td className="whitespace-nowrap">{formatDay(row.paymentDate)}</Td>
            <Td>
              <Truncate text={row.sellerName} className="max-w-40 2xl:max-w-56" />
            </Td>
            <Td>
              <Truncate
                text={row.saleLabel}
                className="max-w-48 min-[1440px]:max-w-64 2xl:max-w-96"
              />
            </Td>
            <Td>
              <Truncate text={row.accountName} className="max-w-40 2xl:max-w-56" />
            </Td>
            <Td numeric>{formatArsMinor(row.amountMinor)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function EditableRate({
  rate,
  csrfToken,
  save,
  onSaved,
}: {
  rate: SellerRate;
  csrfToken: string;
  save: (csrfToken: string, input: RateInput) => Promise<CommissionOutcome>;
  onSaved: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [percent, setPercent] = useState(rate.commissionPercent);
  const [command, setCommand] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  function submit() {
    const commissionPercent = percent.trim();
    if (pending) {
      return;
    }
    if (!PERCENT.test(commissionPercent)) {
      setMessage(PERCENT_HELP);
      return;
    }
    setPending(true);
    setMessage(undefined);
    void save(csrfToken, {
      sellerPartyId: rate.sellerPartyId,
      commissionPercent,
      idempotencyKey: command,
    }).then((outcome) => {
      setPending(false);
      if (outcome === "ok") {
        setEditing(false);
        onSaved("Porcentaje guardado. Las ventas ya confirmadas no cambian.");
        return;
      }
      setMessage(outcomeMessage(outcome));
    });
  }

  return (
    <tr>
      <Td>{rate.displayName}</Td>
      <Td>
        {editing ? (
          <>
            <input
              aria-label={`Porcentaje de ${rate.displayName}`}
              inputMode="decimal"
              className="w-24 rounded-lg border border-[#D6D0C8] px-2 py-1"
              value={percent}
              onChange={(event) => {
                setPercent(event.target.value);
                setCommand(crypto.randomUUID());
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  submit();
                }
              }}
            />
            {message === undefined ? null : (
              <p className="mt-1 text-xs text-[#C81E45]">{message}</p>
            )}
          </>
        ) : (
          `${rate.commissionPercent}%`
        )}
      </Td>
      <Td>
        <RowActions>
          {editing ? (
            <>
              <IconButton
                label="Guardar"
                icon={Check}
                tone="primary"
                disabled={pending}
                onClick={submit}
              />
              <IconButton
                label="Cancelar"
                icon={X}
                onClick={() => {
                  setEditing(false);
                  setPercent(rate.commissionPercent);
                  setMessage(undefined);
                }}
              />
            </>
          ) : (
            <IconButton
              label={`Editar porcentaje de ${rate.displayName}`}
              icon={Pencil}
              onClick={() => {
                setPercent(rate.commissionPercent);
                setEditing(true);
              }}
            />
          )}
        </RowActions>
      </Td>
    </tr>
  );
}

function RateForm({
  rates,
  csrfToken,
  save,
  onSaved,
}: {
  rates: readonly SellerRate[];
  csrfToken: string;
  save: (csrfToken: string, input: RateInput) => Promise<CommissionOutcome>;
  onSaved: () => void;
}) {
  const [sellerPartyId, setSellerPartyId] = useState(rates[0]?.sellerPartyId ?? "");
  const [percent, setPercent] = useState("");
  const [command, setCommand] = useState(() => crypto.randomUUID());
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const current = `${sellerPartyId}\n${percent}`;
  if (current !== signature) {
    setSignature(current);
    setCommand(crypto.randomUUID());
  }
  return (
    <form
      className="form max-w-md"
      onSubmit={(event) => {
        event.preventDefault();
        const commissionPercent = percent.trim();
        if (pending || sellerPartyId === "" || !PERCENT.test(commissionPercent)) {
          setMessage(PERCENT_HELP);
          return;
        }
        setPending(true);
        setMessage(undefined);
        void save(csrfToken, { sellerPartyId, commissionPercent, idempotencyKey: command }).then(
          (outcome) => {
            setPending(false);
            if (outcome === "ok") {
              setPercent("");
              setMessage("Porcentaje guardado. Las ventas ya confirmadas no cambian.");
              onSaved();
              return;
            }
            setMessage(outcomeMessage(outcome));
          },
        );
      }}
    >
      <fieldset>
        <legend>Configurar porcentaje</legend>
        <label>
          Vendedor
          <select
            name="sellerPartyId"
            value={sellerPartyId}
            onChange={(event) => setSellerPartyId(event.target.value)}
          >
            {rates.map((rate) => (
              <option key={rate.sellerPartyId} value={rate.sellerPartyId}>
                {rate.displayName}
              </option>
            ))}
          </select>
        </label>
        <label>
          Porcentaje
          <input
            name="commissionPercent"
            inputMode="decimal"
            value={percent}
            required
            onChange={(event) => setPercent(event.target.value)}
          />
        </label>
        <Button type="submit" disabled={pending}>
          Guardar porcentaje
        </Button>
        {message === undefined ? null : <p className="form-message">{message}</p>}
      </fieldset>
    </form>
  );
}

function PaymentForm({
  commissions,
  accounts,
  csrfToken,
  save,
  onSaved,
}: {
  commissions: readonly SaleCommission[];
  accounts: readonly CatalogAccount[];
  csrfToken: string;
  save: (csrfToken: string, input: PaymentInput) => Promise<CommissionOutcome>;
  onSaved: (message: string) => void;
}) {
  const [saleCommissionId, setSaleCommissionId] = useState(commissions[0]?.saleCommissionId ?? "");
  const [financialAccountId, setFinancialAccountId] = useState(accounts[0]?.accountId ?? "");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(argentinaToday);
  const [command, setCommand] = useState(newPayment);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const current = `${saleCommissionId}\n${financialAccountId}\n${amount}\n${paymentDate}`;
  if (current !== signature) {
    setSignature(current);
    setCommand(newPayment());
  }
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const amountMinor = parseArsToMinor(amount);
        if (
          pending ||
          saleCommissionId === "" ||
          financialAccountId === "" ||
          amountMinor === undefined ||
          !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)
        ) {
          setMessage("Revisá la comisión, la cuenta, el importe y la fecha.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void save(csrfToken, {
          paymentId: command.paymentId,
          saleCommissionId,
          financialAccountId,
          amountMinor,
          paymentDate,
          currency: "ARS",
          idempotencyKey: command.idempotencyKey,
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setAmount("");
            const success = "Pago registrado. Sale de la caja y no genera crédito fiscal de IVA.";
            setMessage(success);
            onSaved(success);
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Registrar pago</legend>
        <label>
          Comisión
          <select
            name="saleCommissionId"
            value={saleCommissionId}
            onChange={(event) => setSaleCommissionId(event.target.value)}
          >
            {commissions.map((row) => (
              <option key={row.saleCommissionId} value={row.saleCommissionId}>
                {row.sellerName} · {row.description} · pendiente{" "}
                {formatArsMinor(row.pendingAmountMinor)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Cuenta
          <select
            name="financialAccountId"
            value={financialAccountId}
            onChange={(event) => setFinancialAccountId(event.target.value)}
          >
            {accounts.map((account) => (
              <option key={account.accountId} value={account.accountId}>
                {account.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Importe
          <input
            name="amount"
            inputMode="decimal"
            value={amount}
            required
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label>
          Fecha
          <input
            name="paymentDate"
            type="date"
            value={paymentDate}
            required
            onChange={(event) => setPaymentDate(event.target.value)}
          />
        </label>
        <div className="form-footer">
          <Button type="submit" disabled={pending || accounts.length === 0}>
            Registrar pago
          </Button>
          {message === undefined ? null : <p className="form-message">{message}</p>}
        </div>
      </fieldset>
    </form>
  );
}

function newPayment(): { paymentId: string; idempotencyKey: string } {
  return { paymentId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() };
}

function outcomeMessage(outcome: Exclude<CommissionOutcome, "ok">): string {
  if (outcome === "invalid") {
    return "Revisá los datos.";
  }
  if (outcome === "conflict") {
    return "Esa operación ya se envió con otros datos.";
  }
  if (outcome === "forbidden") {
    return "No tenés permiso para esta operación.";
  }
  return "No pudimos guardar la operación.";
}
