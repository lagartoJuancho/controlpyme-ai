import { useState, type ReactNode } from "react";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogAccount, CatalogParty, LoadResult } from "../catalog/types.js";
import {
  Badge,
  EmptyState,
  Input,
  Notice,
  SectionHeader,
  Select,
  Table,
  Td,
  Th,
} from "../components/ui/index.js";
import { formatDay } from "../dashboard/range.js";
import { formatArsMinor, formatUsdMinor } from "../money/format-ars.js";
import type { OpeningRow, TransferRow, WithdrawalRow } from "./types.js";

export function OpeningTable({
  rows,
  accounts,
}: {
  rows: LoadResult<OpeningRow[]> | undefined;
  accounts: CatalogAccount[];
}) {
  return (
    <Section title="Saldos iniciales" rows={rows} empty="Todavía no hay saldos iniciales.">
      {(data) => (
        <Table label="Saldos iniciales">
          <thead>
            <tr>
              <Th>Fecha de corte</Th>
              <Th>Cuenta</Th>
              <Th>Procedencia</Th>
              <Th numeric>Importe</Th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.openingBalanceId}>
                <Td className="whitespace-nowrap">{formatDay(row.balanceDate)}</Td>
                <Td>{accountName(accounts, row.financialAccountId)}</Td>
                <Td>{row.provenance}</Td>
                <Td numeric>{formatArsMinor(row.amountMinor)}</Td>
              </tr>
            ))}
          </tbody>
          <TotalRow label="Total" span={3} amounts={data.map((row) => row.amountMinor)} />
        </Table>
      )}
    </Section>
  );
}

export function WithdrawalTable({
  rows,
  accounts,
  partners,
}: {
  rows: LoadResult<WithdrawalRow[]> | undefined;
  accounts: CatalogAccount[];
  partners: CatalogParty[];
}) {
  return (
    <Section title="Retiros de socios" rows={rows} empty="Todavía no hay retiros.">
      {(data) => (
        <Table label="Retiros de socios">
          <thead>
            <tr>
              <Th>Fecha</Th>
              <Th>Socio</Th>
              <Th>Cuenta</Th>
              <Th>Referencia</Th>
              <Th numeric>Importe</Th>
              <Th numeric>Equivalente US$</Th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.withdrawalId}>
                <Td className="whitespace-nowrap">{formatDay(row.withdrawalDate)}</Td>
                <Td>{partnerName(partners, row.partnerPartyId)}</Td>
                <Td>{accountName(accounts, row.financialAccountId)}</Td>
                <Td>{row.reference ?? "—"}</Td>
                <Td numeric>{formatArsMinor(row.amountMinor)}</Td>
                <Td numeric>
                  {row.blueRateArsPerUsd === null || row.usdAmountMinor === null
                    ? "Sin cotización"
                    : formatUsdMinor(row.usdAmountMinor)}
                </Td>
              </tr>
            ))}
          </tbody>
          <TotalRow label="Total" span={4} amounts={data.map((row) => row.amountMinor)} trailing />
        </Table>
      )}
    </Section>
  );
}

export function TransferTable({
  rows,
  accounts,
}: {
  rows: LoadResult<TransferRow[]> | undefined;
  accounts: CatalogAccount[];
}) {
  return (
    <Section title="Transferencias" rows={rows} empty="Todavía no hay transferencias.">
      {(data) => (
        <Table label="Transferencias">
          <thead>
            <tr>
              <Th>Fecha</Th>
              <Th>Desde</Th>
              <Th>Hacia</Th>
              <Th>Referencia</Th>
              <Th numeric>Importe</Th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.transferId}>
                <Td className="whitespace-nowrap">{formatDay(row.transferDate)}</Td>
                <Td>{accountName(accounts, row.sourceAccountId)}</Td>
                <Td>{accountName(accounts, row.destinationAccountId)}</Td>
                <Td>{row.reference ?? "—"}</Td>
                <Td numeric>{formatArsMinor(row.amountMinor)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Section>
  );
}

type LedgerEntry = {
  id: string;
  date: string;
  type: "Saldo inicial" | "Retiro de socio" | "Transferencia";
  detail: string;
  accountId: string;
  signedMinor: string;
};

/**
 * One list for every movement the API exposes. Each transfer is two entries (out and in).
 * There is no running balance: collections and payments are not listed by the API yet.
 */
export function Ledger({
  openings,
  withdrawals,
  transfers,
  accounts,
  partners,
}: {
  openings: LoadResult<OpeningRow[]> | undefined;
  withdrawals: LoadResult<WithdrawalRow[]> | undefined;
  transfers: LoadResult<TransferRow[]> | undefined;
  accounts: CatalogAccount[];
  partners: CatalogParty[];
}) {
  const [accountId, setAccountId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  if (openings === undefined || withdrawals === undefined || transfers === undefined) {
    return <Notice>Cargando movimientos…</Notice>;
  }
  if (openings.status !== "ok") {
    return <Notice>{loadMessage(openings)}</Notice>;
  }
  if (withdrawals.status !== "ok") {
    return <Notice>{loadMessage(withdrawals)}</Notice>;
  }
  if (transfers.status !== "ok") {
    return <Notice>{loadMessage(transfers)}</Notice>;
  }
  const entries: LedgerEntry[] = [
    ...openings.data.map((row) => ({
      id: row.openingBalanceId,
      date: row.balanceDate,
      type: "Saldo inicial" as const,
      detail: row.provenance,
      accountId: row.financialAccountId,
      signedMinor: row.amountMinor,
    })),
    ...withdrawals.data.map((row) => ({
      id: row.withdrawalId,
      date: row.withdrawalDate,
      type: "Retiro de socio" as const,
      detail: partnerName(partners, row.partnerPartyId),
      accountId: row.financialAccountId,
      signedMinor: `-${row.amountMinor}`,
    })),
    ...transfers.data.flatMap((row) => [
      {
        id: `${row.transferId}:out`,
        date: row.transferDate,
        type: "Transferencia" as const,
        detail: `A ${accountName(accounts, row.destinationAccountId)}`,
        accountId: row.sourceAccountId,
        signedMinor: `-${row.amountMinor}`,
      },
      {
        id: `${row.transferId}:in`,
        date: row.transferDate,
        type: "Transferencia" as const,
        detail: `Desde ${accountName(accounts, row.sourceAccountId)}`,
        accountId: row.destinationAccountId,
        signedMinor: row.amountMinor,
      },
    ]),
  ];
  const visible = entries
    .filter(
      (entry) =>
        (accountId === "" || entry.accountId === accountId) &&
        (from === "" || entry.date >= from) &&
        (to === "" || entry.date <= to),
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-semibold text-[#6B6578]">
          Cuenta
          <Select
            className="mt-1"
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
          >
            <option value="">Todas las cuentas</option>
            {accounts.map((account) => (
              <option key={account.accountId} value={account.accountId}>
                {account.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="text-xs font-semibold text-[#6B6578]">
          Desde
          <Input
            className="mt-1"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label className="text-xs font-semibold text-[#6B6578]">
          Hasta
          <Input
            className="mt-1"
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
      </div>
      {visible.length === 0 ? (
        <EmptyState title="No hay movimientos para mostrar." />
      ) : (
        <Table label="Movimientos">
          <thead>
            <tr>
              <Th>Fecha</Th>
              <Th>Tipo</Th>
              <Th>Cuenta</Th>
              <Th>Detalle</Th>
              <Th numeric>Importe</Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((entry) => (
              <tr key={entry.id}>
                <Td className="whitespace-nowrap">{formatDay(entry.date)}</Td>
                <Td>
                  <Badge tone={entry.signedMinor.startsWith("-") ? "neutral" : "success"}>
                    {entry.type}
                  </Badge>
                </Td>
                <Td>{accountName(accounts, entry.accountId)}</Td>
                <Td>{entry.detail}</Td>
                <Td numeric>{formatArsMinor(entry.signedMinor)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <p className="hint">
        Incluye saldos iniciales, retiros y transferencias. Los cobros, pagos de gastos, comisiones
        y cheques acreditados todavía no aparecen en esta lista, aunque sí impactan en los saldos.
      </p>
    </div>
  );
}

function Section<T>({
  title,
  rows,
  empty,
  children,
}: {
  title: string;
  rows: LoadResult<T[]> | undefined;
  empty: string;
  children: (data: T[]) => ReactNode;
}) {
  return (
    <section>
      <SectionHeader title={title} />
      {rows === undefined ? (
        <Notice>Cargando…</Notice>
      ) : rows.status !== "ok" ? (
        <Notice>{loadMessage(rows)}</Notice>
      ) : rows.data.length === 0 ? (
        <EmptyState title={empty} />
      ) : (
        children(rows.data)
      )}
    </section>
  );
}

function TotalRow({
  label,
  span,
  amounts,
  trailing = false,
}: {
  label: string;
  span: number;
  amounts: string[];
  trailing?: boolean;
}) {
  if (amounts.length < 2) {
    return null;
  }
  const total = amounts.reduce((sum, amount) => sum + BigInt(amount), 0n);
  return (
    <tfoot>
      <tr className="font-semibold">
        <Td colSpan={span}>{label}</Td>
        <Td numeric>{formatArsMinor(total.toString())}</Td>
        {trailing ? <Td /> : null}
      </tr>
    </tfoot>
  );
}

export function accountName(accounts: CatalogAccount[], accountId: string): string {
  return accounts.find((account) => account.accountId === accountId)?.name ?? accountId;
}

function partnerName(partners: CatalogParty[], partnerPartyId: string): string {
  return partners.find((party) => party.partyId === partnerPartyId)?.displayName ?? partnerPartyId;
}
