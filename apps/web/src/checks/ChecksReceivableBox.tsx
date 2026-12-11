import { ArrowUpRight, ScrollText } from "lucide-react";
import { useEffect, useState } from "react";
import type { LoadResult } from "../catalog/types.js";
import { loadMessage } from "../catalog/messages.js";
import { KpiCard, Notice } from "../components/ui/index.js";
import { formatArsMinor } from "../money/format-ars.js";
import { loadChecks } from "./load.js";
import type { ReceivedCheckRow } from "./types.js";

const DETAIL = "En cartera · no suma a Caja total";
const HREF = "/tesoreria?tab=cheques";

export function sumPortfolioChecks(rows: readonly Pick<ReceivedCheckRow, "amountMinor">[]): string {
  let total = 0n;
  for (const row of rows) {
    if (!/^\d+$/.test(row.amountMinor)) {
      throw new Error("check amount is not readable");
    }
    total += BigInt(row.amountMinor);
  }
  return total.toString();
}

export function ChecksReceivableBox({ amountMinor }: { amountMinor: string }) {
  return (
    <KpiCard
      label="Cheques por cobrar"
      icon={ScrollText}
      tone="pending"
      value={formatArsMinor(amountMinor)}
      detail={DETAIL}
      footer={<ChecksLink />}
    />
  );
}

export function ChecksReceivableLoader({
  load = () => loadChecks("in_portfolio"),
}: {
  load?: () => Promise<LoadResult<ReceivedCheckRow[]>>;
}) {
  const [view, setView] = useState<LoadResult<ReceivedCheckRow[]> | undefined>();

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
  }, [load]);

  if (view === undefined) {
    return <Notice>Cargando cheques por cobrar…</Notice>;
  }
  if (view.status !== "ok") {
    return (
      <section
        aria-label="Cheques por cobrar"
        className="grid gap-2 rounded-2xl border border-line bg-surface p-5 shadow-xs"
      >
        <p className="text-micro text-ink-3 uppercase">Cheques por cobrar</p>
        <p className="text-body-sm text-ink-3">{DETAIL}</p>
        <Notice>{loadMessage(view)}</Notice>
        <ChecksLink />
      </section>
    );
  }
  let amountMinor: string;
  try {
    amountMinor = sumPortfolioChecks(view.data);
  } catch {
    return <Notice>No pudimos leer los cheques en cartera.</Notice>;
  }
  return <ChecksReceivableBox amountMinor={amountMinor} />;
}

function ChecksLink() {
  return (
    <a href={HREF} className="link inline-flex items-center gap-1 text-body-sm">
      Ver cheques
      <ArrowUpRight size={14} aria-hidden="true" />
    </a>
  );
}
