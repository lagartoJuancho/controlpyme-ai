import { useEffect, useState } from "react";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogAccount, LoadResult } from "../catalog/types.js";
import { argentinaToday } from "../dashboard/range.js";
import { formatArsMinor } from "../money/format-ars.js";
import "../catalog/catalog.css";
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

const STATUS_LABEL: Record<CheckStatus, string> = {
  in_portfolio: "En cartera",
  deposited: "Depositado",
  cleared: "Acreditado",
  bounced: "Rechazado",
};

const KIND_LABEL: Record<string, string> = {
  iibb: "IIBB",
  ganancias: "Ganancias",
  suss: "SUSS",
  iva: "IVA",
  otra: "Otra",
};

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
    <section className="catalog-section" aria-label="Cheques">
      <h1>Cheques</h1>
      <p className="catalog-lead">
        Cheques recibidos en cartera. Entran en la caja recién cuando se acreditan.
      </p>
      {rows !== undefined && rows.status !== "ok" ? (
        <p className="catalog-message">{loadMessage(rows)}</p>
      ) : null}
      <label>
        Estado
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as CheckStatus | "")}
        >
          <option value="">Todos</option>
          <option value="in_portfolio">En cartera</option>
          <option value="deposited">Depositado</option>
          <option value="cleared">Acreditado</option>
          <option value="bounced">Rechazado</option>
        </select>
      </label>
      {rows?.status === "ok" ? (
        <CheckTable
          rows={rows.data}
          banks={banks}
          canWrite={canWrite}
          csrfToken={write.status === "ready" ? write.csrfToken : ""}
          deposit={saveDeposit}
          clear={saveClear}
          bounce={saveBounce}
          onSaved={() => setVersion((value) => value + 1)}
        />
      ) : null}
    </section>
  );
}

function CheckTable({
  rows,
  banks,
  canWrite,
  csrfToken,
  deposit,
  clear,
  bounce,
  onSaved,
}: {
  rows: readonly ReceivedCheckRow[];
  banks: readonly CatalogAccount[];
  canWrite: boolean;
  csrfToken: string;
  deposit: (csrfToken: string, input: DepositInput) => Promise<CheckOutcome>;
  clear: (csrfToken: string, input: ClearInput) => Promise<CheckOutcome>;
  bounce: (csrfToken: string, input: BounceInput) => Promise<CheckOutcome>;
  onSaved: () => void;
}) {
  const [accountId, setAccountId] = useState("");
  const [actionDate, setActionDate] = useState(argentinaToday);
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  function run(action: Promise<CheckOutcome>) {
    if (pending) {
      return;
    }
    setPending(true);
    setMessage(undefined);
    void action.then((outcome) => {
      setPending(false);
      if (outcome === "ok") {
        setMessage("Cheque actualizado. Si lo reenviás igual, no se duplica.");
        onSaved();
        return;
      }
      setMessage(outcome === "invalid" ? "Revisá los datos." : "No se pudo guardar.");
    });
  }

  return (
    <>
      {canWrite ? (
        <div className="catalog-form">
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
          <label>
            Fecha
            <input
              type="date"
              value={actionDate}
              onChange={(event) => setActionDate(event.target.value)}
            />
          </label>
        </div>
      ) : null}
      {rows.length === 0 ? <p className="catalog-message">No hay cheques.</p> : null}
      <table className="catalog-table">
        <thead>
          <tr>
            <th>Cheque</th>
            <th>Venta</th>
            <th>Vendedor</th>
            <th>Estado</th>
            <th className="catalog-amount">Importe</th>
            <th className="catalog-amount">Retención</th>
            <th className="catalog-amount">Cancela CxC</th>
            {canWrite ? <th>Acción</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.checkId}>
              <td>
                {row.checkNumber} · {row.issuerBank}
                <div>{row.dueDate}</div>
              </td>
              <td>
                {row.saleLabel} · {row.customerName}
              </td>
              <td>{row.sellerName}</td>
              <td>{STATUS_LABEL[row.status]}</td>
              <td className="catalog-amount">{formatArsMinor(row.amountMinor)}</td>
              <td className="catalog-amount">
                {formatArsMinor(row.withholdingAmountMinor)}
                {row.withholdingKind === null ? "" : ` ${KIND_LABEL[row.withholdingKind] ?? ""}`}
              </td>
              <td className="catalog-amount">{formatArsMinor(row.receivableAppliedAmountMinor)}</td>
              {canWrite ? (
                <td>
                  {row.status === "in_portfolio" ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        run(
                          deposit(csrfToken, {
                            checkId: row.checkId,
                            idempotencyKey: crypto.randomUUID(),
                            depositDate: actionDate,
                          }),
                        )
                      }
                    >
                      Depositar
                    </button>
                  ) : null}
                  {row.status === "deposited" ? (
                    <button
                      type="button"
                      disabled={pending || accountId === ""}
                      onClick={() =>
                        run(
                          clear(csrfToken, {
                            checkId: row.checkId,
                            idempotencyKey: crypto.randomUUID(),
                            financialAccountId: accountId,
                            clearDate: actionDate,
                          }),
                        )
                      }
                    >
                      Acreditar
                    </button>
                  ) : null}
                  {row.status === "in_portfolio" || row.status === "deposited" ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        run(
                          bounce(csrfToken, {
                            checkId: row.checkId,
                            idempotencyKey: crypto.randomUUID(),
                            bounceDate: actionDate,
                          }),
                        )
                      }
                    >
                      Rechazar
                    </button>
                  ) : null}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      {message === undefined ? null : <p className="catalog-message">{message}</p>}
    </>
  );
}
