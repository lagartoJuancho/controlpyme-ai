import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CashPosition } from "../catalog/CashPosition.js";
import { PageHeader, Tabs } from "../components/ui/index.js";
import { ChecksPanel } from "../checks/ChecksPanel.js";
import { useSearchParam } from "../navigation/search.js";
import { TreasuryPanel } from "../treasury/TreasuryPanel.js";

export const Route = createFileRoute("/tesoreria")({
  component: TesoreriaPage,
});

function TesoreriaPage() {
  const requested = useSearchParam("tab");
  const nuevo = useSearchParam("nuevo");
  const initial =
    requested === "movimientos" || requested === "transferencias" || requested === "cheques"
      ? requested
      : "cuentas";
  const [tab, setTab] = useState(initial);
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let active = true;
    void fetch("/auth/me", { credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) {
          return null;
        }
        const body = (await response.json()) as { role?: unknown };
        return body.role === "ADMIN" ? "ADMIN" : null;
      })
      .then((role) => {
        if (active) {
          setAdmin(role === "ADMIN");
        }
      })
      .catch(() => {
        if (active) {
          setAdmin(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <div>
      <PageHeader
        title="Tesorería"
        description="Saldos, movimientos y cheques. El alta de cuentas está en Configuración."
      />
      <Tabs
        label="Tesorería"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "cuentas", label: "Cuentas y saldos" },
          { id: "movimientos", label: "Movimientos" },
          { id: "transferencias", label: "Transferencias" },
          { id: "cheques", label: "Cheques" },
        ]}
      />
      <div className="mt-4">
        {tab === "cuentas" ? (
          <>
            <CashPosition
              showCreate={false}
              showMovements={false}
              heading="Cuentas y saldos"
              lead="Solo la vista de saldos. Las cuentas nuevas se cargan en Configuración."
            />
            {admin ? (
              <p className="text-sm text-[#6B6578]">
                <a className="font-semibold text-[#5B44DA]" href="/configuracion?seccion=cuentas">
                  Administrar cuentas y cajas
                </a>
              </p>
            ) : null}
          </>
        ) : null}
        {tab === "movimientos" ? <TreasuryPanel focus="movements" layout="inline" /> : null}
        {tab === "transferencias" ? (
          <TreasuryPanel
            focus="transfer"
            layout="drawers"
            initialDrawer={nuevo === "transferencia" ? "transfer" : null}
          />
        ) : null}
        {tab === "cheques" ? <ChecksPanel /> : null}
      </div>
    </div>
  );
}
