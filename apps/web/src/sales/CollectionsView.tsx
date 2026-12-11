import { HandCoins } from "lucide-react";
import { useEffect, useState } from "react";
import { loadMessage } from "../catalog/messages.js";
import type { CatalogParty, LoadResult } from "../catalog/types.js";
import type { ReceivedCheckRow } from "../checks/types.js";
import { CHECK_STATUS_LABEL, CHECK_STATUS_TONE, WITHHOLDING_LABEL } from "../checks/labels.js";
import {
  Badge,
  EmptyState,
  Notice,
  SectionHeader,
  Table,
  Td,
  Th,
  Truncate,
} from "../components/ui/index.js";
import { formatDay } from "../dashboard/range.js";
import { formatArsMinor } from "../money/format-ars.js";
import { loadCollections, type ListedCollection, type SalesPeriod } from "./load.js";
import type { ConfirmedSaleRow } from "./types.js";

const INSTRUMENT_LABEL = {
  cash: "Efectivo",
  transfer: "Transferencia",
  check: "Cheque",
  canje: "Canje",
} as const;

/**
 * The API has no list of collections yet. This shows what it does expose: how much of each sale
 * is already cancelled, and the detail of the collections made by check.
 */
export function CollectionsView({
  sales,
  customers,
  loadChecks,
  loadCollections: readCollections = loadCollections,
  period,
}: {
  sales: LoadResult<ConfirmedSaleRow[]> | undefined;
  customers: CatalogParty[];
  loadChecks: () => Promise<LoadResult<ReceivedCheckRow[]>>;
  loadCollections?: (period?: SalesPeriod) => Promise<LoadResult<ListedCollection[]>>;
  period?: SalesPeriod;
}) {
  const [checks, setChecks] = useState<LoadResult<ReceivedCheckRow[]> | undefined>();
  const [collections, setCollections] = useState<LoadResult<ListedCollection[]> | undefined>();
  useEffect(() => {
    let active = true;
    void loadChecks().then((next) => {
      if (active) {
        setChecks(next);
      }
    });
    void readCollections(period).then((next) => {
      if (active) {
        setCollections(next);
      }
    });
    return () => {
      active = false;
    };
  }, [loadChecks, readCollections, sales, period]);

  if (sales === undefined) {
    return <Notice>Cargando cobros…</Notice>;
  }
  if (sales.status !== "ok") {
    return <Notice>{loadMessage(sales)}</Notice>;
  }
  const collected = sales.data.filter(
    (sale) => sale.collectionState === "partial" || sale.collectionState === "collected",
  );
  const names = new Map(customers.map((party) => [party.partyId, party.displayName]));

  return (
    <div className="grid gap-8">
      <section aria-label="Cobrado por venta">
        <SectionHeader
          title="Cobrado por venta"
          description="Cuánto de cada venta ya está cancelado. Incluye retenciones y canje."
        />
        {collected.length === 0 ? (
          <EmptyState icon={HandCoins} title="Todavía no hay cobros." />
        ) : (
          <Table label="Cobrado por venta" compact>
            <thead>
              <tr>
                <Th>Fecha de venta</Th>
                <Th>Cliente</Th>
                <Th>Venta</Th>
                <Th numeric>Total</Th>
                <Th numeric>Cancelado</Th>
                <Th numeric>Pendiente</Th>
              </tr>
            </thead>
            <tbody>
              {collected.map((sale) => (
                <tr key={sale.saleId}>
                  <Td className="whitespace-nowrap">{formatDay(sale.saleDate)}</Td>
                  <Td>
                    <Truncate
                      text={names.get(sale.customerPartyId) ?? sale.customerPartyId}
                      className="max-w-28 min-[1440px]:max-w-40 2xl:max-w-56"
                    />
                  </Td>
                  <Td>
                    <Truncate
                      text={sale.description}
                      className="max-w-32 min-[1440px]:max-w-48 2xl:max-w-72"
                    />
                  </Td>
                  <Td numeric>{formatArsMinor(sale.totalAmountMinor)}</Td>
                  <Td numeric className="font-semibold text-positive">
                    {formatArsMinor(
                      (
                        BigInt(sale.totalAmountMinor) - BigInt(sale.receivableOpenAmountMinor)
                      ).toString(),
                    )}
                  </Td>
                  <Td
                    numeric
                    className={
                      sale.receivableOpenAmountMinor === "0" ? "text-ink-3" : "text-pending"
                    }
                  >
                    {formatArsMinor(sale.receivableOpenAmountMinor)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>
      <CollectionTable rows={collections} />
      {checks?.status === "ok" && checks.data.length > 0 ? (
        <section aria-label="Cobros con cheque">
          <SectionHeader
            title="Cobros con cheque"
            description="Entran en la caja recién cuando se acreditan."
          />
          <Table label="Cobros con cheque" compact>
            <thead>
              <tr>
                <Th>Vencimiento</Th>
                <Th>Venta</Th>
                <Th>Cheque</Th>
                <Th>Estado</Th>
                <Th numeric>Retención</Th>
                <Th numeric>Importe</Th>
              </tr>
            </thead>
            <tbody>
              {checks.data.map((check) => (
                <tr key={check.checkId}>
                  <Td className="whitespace-nowrap">{formatDay(check.dueDate)}</Td>
                  <Td>
                    <Truncate
                      text={`${check.saleLabel} · ${check.customerName}`}
                      className="max-w-44 min-[1440px]:max-w-64"
                    />
                  </Td>
                  <Td>
                    <Truncate
                      text={`${check.checkNumber} · ${check.issuerBank}`}
                      className="max-w-36 min-[1440px]:max-w-56"
                    />
                  </Td>
                  <Td>
                    <Badge tone={CHECK_STATUS_TONE[check.status]}>
                      {CHECK_STATUS_LABEL[check.status]}
                    </Badge>
                  </Td>
                  <Td numeric>
                    {formatArsMinor(check.withholdingAmountMinor)}
                    {check.withholdingKind === null
                      ? ""
                      : ` ${WITHHOLDING_LABEL[check.withholdingKind]}`}
                  </Td>
                  <Td numeric>{formatArsMinor(check.amountMinor)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
      ) : null}
    </div>
  );
}

function CollectionTable({ rows }: { rows: LoadResult<ListedCollection[]> | undefined }) {
  if (rows === undefined) {
    return <Notice>Cargando el detalle de cobros…</Notice>;
  }
  if (rows.status !== "ok") {
    return <Notice>{loadMessage(rows)}</Notice>;
  }
  return (
    <section aria-label="Cobros registrados">
      <SectionHeader
        title="Cobros registrados"
        description="Cada cobro con su medio y su cuenta."
      />
      {rows.data.length === 0 ? (
        <EmptyState icon={HandCoins} title="Todavía no hay cobros registrados." />
      ) : (
        <Table label="Cobros registrados" compact>
          <thead>
            <tr>
              <Th>Fecha</Th>
              <Th>Cliente</Th>
              <Th>Venta</Th>
              <Th>Medio</Th>
              <Th>Cuenta</Th>
              <Th numeric>Recibido</Th>
              <Th numeric>Retenciones</Th>
              <Th numeric>Aplicado</Th>
            </tr>
          </thead>
          <tbody>
            {rows.data.map((row) => (
              <tr key={row.collectionId}>
                <Td className="whitespace-nowrap">{formatDay(row.collectionDate)}</Td>
                <Td>
                  <Truncate
                    text={row.customerName}
                    className="max-w-20 min-[1440px]:max-w-36 2xl:max-w-56"
                  />
                </Td>
                <Td>
                  <Truncate
                    text={row.saleLabel}
                    className="max-w-24 min-[1440px]:max-w-44 2xl:max-w-72"
                  />
                </Td>
                <Td>{INSTRUMENT_LABEL[row.instrument]}</Td>
                <Td>
                  <Truncate
                    text={row.accountName ?? "Cheque"}
                    className="max-w-20 min-[1440px]:max-w-32"
                  />
                </Td>
                <Td numeric className="font-semibold">
                  {formatArsMinor(row.amountMinor)}
                </Td>
                <Td numeric>{formatArsMinor(row.withholdingAmountMinor)}</Td>
                <Td numeric>{formatArsMinor(row.appliedAmountMinor)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </section>
  );
}
