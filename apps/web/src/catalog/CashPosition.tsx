import { Banknote, Landmark, Plus, Repeat2, Vault } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  KpiCard,
  Notice,
  SectionHeader,
  Table,
  Td,
  Th,
} from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import { ChecksReceivableLoader } from "../checks/ChecksReceivableBox.js";
import { loadChecks } from "../checks/load.js";
import type { ReceivedCheckRow } from "../checks/types.js";
import { formatArsMinor } from "../money/format-ars.js";
import { TreasuryPanel } from "../treasury/TreasuryPanel.js";
import { AccountCreateForm } from "./CreateForms.js";
import { createAccount, loadCashPosition, loadWriteSession, type WriteSession } from "./load.js";
import { loadMessage } from "./messages.js";
import type { CashView, CatalogAccount, CatalogBalance, LoadResult } from "./types.js";

const KIND_LABEL = {
  bank: "Banco",
  cash: "Efectivo",
  canje: "Canje",
} as const;

const KIND_ICON = {
  bank: Landmark,
  cash: Banknote,
  canje: Repeat2,
} as const;

interface CashPositionProps {
  load?: () => Promise<CashView>;
  session?: () => Promise<WriteSession>;
  createAccount?: typeof createAccount;
  showCreate?: boolean;
  createInDrawer?: boolean;
  showMovements?: boolean;
  heading?: string;
  lead?: string;
  loadChecks?: () => Promise<LoadResult<ReceivedCheckRow[]>>;
}

export function CashPosition({
  load = loadCashPosition,
  session = loadWriteSession,
  createAccount: saveAccount = createAccount,
  showCreate = true,
  createInDrawer = false,
  showMovements = true,
  heading = "Caja",
  lead = "Dinero en las cuentas de la empresa.",
  loadChecks: readChecks = () => loadChecks("in_portfolio"),
}: CashPositionProps) {
  const [view, setView] = useState<CashView | undefined>();
  const [write, setWrite] = useState<WriteSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const toast = useToast();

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

  const reload = () => setVersion((current) => current + 1);
  const form = (onSaved: (message: string) => void) =>
    showCreate && write.status === "ready" ? (
      <AccountCreateForm
        submit={(input) => saveAccount(write.csrfToken, input)}
        onSaved={onSaved}
      />
    ) : null;

  return (
    <div className="grid gap-4">
      <SectionHeader
        title={heading}
        description={lead}
        {...(createInDrawer && showCreate && write.status === "ready"
          ? {
              actions: (
                <Button icon={Plus} onClick={() => setCreating(true)}>
                  Nueva cuenta
                </Button>
              ),
            }
          : {})}
      />
      {view === undefined ? <Notice>Cargando caja…</Notice> : null}
      {view !== undefined ? <CashTotal cash={view.cash} /> : null}
      <ChecksReceivableLoader load={readChecks} />
      {createInDrawer ? null : form(reload)}
      {view !== undefined ? (
        <section aria-label="Cuentas">
          <AccountTable accounts={view.accounts} balances={view.balances} />
        </section>
      ) : null}
      {showMovements ? <TreasuryPanel /> : null}
      <p className="hint">
        Los saldos salen de los movimientos confirmados. El canje no entra en estos movimientos.
      </p>
      <Drawer
        open={createInDrawer && creating}
        title="Nueva cuenta"
        description="Un banco, una caja de efectivo o una cuenta de canje."
        onClose={() => setCreating(false)}
      >
        {form((message) => {
          setCreating(false);
          toast(message);
          reload();
        })}
      </Drawer>
    </div>
  );
}

function CashTotal({ cash }: { cash: CashView["cash"] }) {
  if (cash.status !== "ok") {
    return <Notice>{loadMessage(cash)}</Notice>;
  }
  return (
    <KpiCard
      label="Caja consolidada"
      icon={Vault}
      tone="positive"
      value={formatArsMinor(cash.data.balanceMinor)}
      detail="No incluye cheques en cartera."
      className="max-w-md"
    />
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
    return <Notice>{loadMessage(accounts)}</Notice>;
  }
  if (accounts.data.length === 0) {
    return (
      <EmptyState
        icon={Landmark}
        title="Todavía no hay cuentas."
        detail="Cargá tus bancos y cajas de efectivo para ver los saldos."
      />
    );
  }
  const byAccount = new Map<string, CatalogBalance>();
  if (balances.status === "ok") {
    for (const balance of balances.data) {
      byAccount.set(balance.accountId, balance);
    }
  }
  return (
    <div className="grid gap-3">
      {balances.status === "ok" ? null : <Notice>{loadMessage(balances)}</Notice>}
      <Table label="Cuentas">
        <thead>
          <tr>
            <Th>Cuenta</Th>
            <Th>Tipo</Th>
            <Th>Moneda</Th>
            <Th>En la caja</Th>
            <Th numeric>Saldo</Th>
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
      </Table>
    </div>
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
  const Icon = KIND_ICON[account.kind];
  return (
    <tr>
      <Td>
        <span className="inline-flex items-center gap-2.5 font-medium">
          <span
            aria-hidden="true"
            className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-surface-sunken text-ink-3"
          >
            <Icon size={14} />
          </span>
          {account.name}
        </span>
      </Td>
      <Td className="text-ink-2">{KIND_LABEL[account.kind]}</Td>
      <Td className="text-ink-3">{account.currency}</Td>
      <Td>
        <Badge tone={account.includedInCash ? "success" : "neutral"} dot={false}>
          {account.includedInCash ? "Sí" : "No"}
        </Badge>
      </Td>
      <Td numeric className="font-semibold">
        {amount}
      </Td>
    </tr>
  );
}
