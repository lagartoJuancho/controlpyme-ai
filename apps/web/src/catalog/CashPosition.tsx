import { useEffect, useState } from "react";
import { formatArsMinor } from "../money/format-ars.js";
import "./catalog.css";
import { TreasuryPanel } from "../treasury/TreasuryPanel.js";
import { AccountCreateForm } from "./CreateForms.js";
import { createAccount, loadCashPosition, loadWriteSession, type WriteSession } from "./load.js";
import { loadMessage } from "./messages.js";
import type { CashView, CatalogAccount, CatalogBalance } from "./types.js";

const KIND_LABEL = {
  bank: "Banco",
  cash: "Efectivo",
  canje: "Canje",
} as const;

interface CashPositionProps {
  load?: () => Promise<CashView>;
  session?: () => Promise<WriteSession>;
  createAccount?: typeof createAccount;
  showCreate?: boolean;
  showMovements?: boolean;
  heading?: string;
  lead?: string;
}

export function CashPosition({
  load = loadCashPosition,
  session = loadWriteSession,
  createAccount: saveAccount = createAccount,
  showCreate = true,
  showMovements = true,
  heading = "Caja",
  lead = "Dinero en las cuentas de la empresa.",
}: CashPositionProps) {
  const [view, setView] = useState<CashView | undefined>();
  const [write, setWrite] = useState<WriteSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void load().then((next) => {
      if (active) {
        setView(next);
      }
    });
    return () => {
      active = false;
    };
  }, [load, version]);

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

  return (
    <div className="catalog-page">
      <h1>{heading}</h1>
      <p className="catalog-lead">{lead}</p>
      {view === undefined ? <p className="catalog-message">Cargando caja…</p> : null}
      {view !== undefined ? <CashTotal cash={view.cash} /> : null}
      {showCreate && write.status === "ready" ? (
        <AccountCreateForm
          submit={(input) => saveAccount(write.csrfToken, input)}
          onSaved={() => setVersion((current) => current + 1)}
        />
      ) : null}
      {view !== undefined ? (
        <section className="catalog-section" aria-label="Cuentas">
          <h2>Cuentas</h2>
          <AccountTable accounts={view.accounts} balances={view.balances} />
        </section>
      ) : null}
      {showMovements ? <TreasuryPanel /> : null}
      <p className="catalog-note">
        Los saldos salen de los movimientos confirmados. El canje no entra en estos movimientos.
      </p>
    </div>
  );
}

function CashTotal({ cash }: { cash: CashView["cash"] }) {
  if (cash.status !== "ok") {
    return <p className="catalog-message">{loadMessage(cash)}</p>;
  }
  return (
    <div className="cash-total">
      <p className="cash-total-label">Caja consolidada</p>
      <p className="cash-total-value">{formatArsMinor(cash.data.balanceMinor)}</p>
    </div>
  );
}

function AccountTable({
  accounts,
  balances,
}: {
  accounts: CashView["accounts"];
  balances: CashView["balances"];
}) {
  if (accounts.status !== "ok") {
    return <p className="catalog-message">{loadMessage(accounts)}</p>;
  }
  if (accounts.data.length === 0) {
    return <p className="catalog-message">Todavía no hay cuentas.</p>;
  }
  const byAccount = new Map<string, CatalogBalance>();
  if (balances.status === "ok") {
    for (const balance of balances.data) {
      byAccount.set(balance.accountId, balance);
    }
  }
  return (
    <>
      {balances.status === "ok" ? null : <p className="catalog-message">{loadMessage(balances)}</p>}
      <table className="catalog-table">
        <thead>
          <tr>
            <th>Cuenta</th>
            <th>Tipo</th>
            <th>Moneda</th>
            <th>En la caja</th>
            <th className="catalog-amount">Saldo</th>
          </tr>
        </thead>
        <tbody>
          {accounts.data.map((account) => (
            <AccountRow
              key={account.accountId}
              account={account}
              balance={byAccount.get(account.accountId)}
              shown={balances.status === "ok"}
            />
          ))}
        </tbody>
      </table>
    </>
  );
}

function AccountRow({
  account,
  balance,
  shown,
}: {
  account: CatalogAccount;
  balance: CatalogBalance | undefined;
  shown: boolean;
}) {
  const amount = !shown
    ? "—"
    : balance === undefined
      ? "Sin saldo"
      : formatArsMinor(balance.balanceMinor);
  return (
    <tr>
      <td>{account.name}</td>
      <td>{KIND_LABEL[account.kind]}</td>
      <td>{account.currency}</td>
      <td>{account.includedInCash ? "Sí" : "No"}</td>
      <td className="catalog-amount">{amount}</td>
    </tr>
  );
}
