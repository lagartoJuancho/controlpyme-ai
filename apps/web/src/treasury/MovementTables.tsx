import { useEffect, useState, type ReactNode } from "react";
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
import { loadCashbook, type CashbookRow } from "./load.js";
import type { OpeningRow, TransferRow, WithdrawalRow } from "./types.js";

const KIND_LABEL: Record<CashbookRow["kind"], string> = {
  opening: "Saldo inicial",
  collection: "Cobro",
  check_clearance: "Cheque acreditado",
  expense_payment: "Pago de gasto",
  commission_payment: "Pago de comisión",
  transfer: "Transferencia",
  partner_withdrawal: "Retiro de socio",
};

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

/** Chronological cash book. The balance includes movements before the selected dates. */
export function Ledger({ accounts }: { accounts: CatalogAccount[] }) {
  const [accountId, setAccountId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rows, setRows] = useState<LoadResult<CashbookRow[]> | undefined>();
  useEffect(() => {
    let active = true;
    void loadCashbook({ accountId, from, to }).then((next) => {
      if (active) {
        setRows(next);
      }
    });
    return () => {
      active = false;
    };
  }, [accountId, from, to]);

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
            <option value="">Caja consolidada</option>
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
      {rows === undefined ? (
        <Notice>Cargando movimientos…</Notice>
      ) : rows.status !== "ok" ? (
        <Notice>{loadMessage(rows)}</Notice>
      ) : rows.data.length === 0 ? (
        <EmptyState title="No hay movimientos para mostrar." />
      ) : (
        <Table label="Movimientos">
          <thead>
            <tr>
              <Th>Fecha</Th>
              <Th>Tipo</Th>
              <Th>Descripción</Th>
              <Th>Cuenta</Th>
              <Th numeric>Entrada</Th>
              <Th numeric>Salida</Th>
              <Th numeric>Saldo</Th>
            </tr>
          </thead>
          <tbody>
            {rows.data.map((row) => (
              <tr key={row.movementId}>
                <Td className="whitespace-nowrap">{formatDay(row.movementDate)}</Td>
                <Td>
                  <Badge tone={row.direction === "out" ? "neutral" : "success"}>
                    {KIND_LABEL[row.kind]}
                  </Badge>
                </Td>
                <Td>
                  {row.description}
                  {row.counterparty === "" ? "" : ` · ${row.counterparty}`}
                </Td>
                <Td>{row.accountName}</Td>
                <Td numeric>{row.direction === "in" ? formatArsMinor(row.amountMinor) : ""}</Td>
                <Td numeric>{row.direction === "out" ? formatArsMinor(row.amountMinor) : ""}</Td>
                <Td numeric>{formatArsMinor(row.balanceMinor)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <p className="hint">
        El saldo arrastra los movimientos anteriores al rango. Los aportes de capital no se cargan
        en tesorería.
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
