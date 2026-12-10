import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CashPosition } from "../catalog/CashPosition.js";
import { PartyLists } from "../catalog/PartyLists.js";
import { PageHeader } from "../components/ui/index.js";
import { CommissionsPanel } from "../commissions/CommissionsPanel.js";
import { useSearchParam } from "../navigation/search.js";
import { TreasuryPanel } from "../treasury/TreasuryPanel.js";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

const SECTIONS = [
  { id: "cuentas", label: "Cuentas y cajas" },
  { id: "saldos", label: "Saldos iniciales" },
  { id: "clientes", label: "Clientes" },
  { id: "proveedores", label: "Proveedores" },
  { id: "vendedores", label: "Vendedores y comisiones" },
  { id: "auditoria", label: "Auditoría" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export const Route = createFileRoute("/configuracion")({
  component: ConfiguracionPage,
});

function ConfiguracionPage() {
  const requested = useSearchParam("seccion");
  const initial = SECTIONS.some((section) => section.id === requested)
    ? (requested as SectionId)
    : "cuentas";
  const [section, setSection] = useState<SectionId>(initial);
  const [role, setRole] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    void fetch("/auth/me", { credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) {
          return null;
        }
        const body = (await response.json()) as { role?: unknown };
        return typeof body.role === "string" ? body.role : null;
      })
      .then((next) => {
        if (active) {
          setRole(next);
        }
      })
      .catch(() => {
        if (active) {
          setRole(null);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  const blocked = role !== undefined && role !== null && role !== "ADMIN";
  return (
    <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label="Configuración" className="flex flex-col gap-1">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={section === item.id ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${
              section === item.id ? "bg-white text-[#4B39B1]" : "text-[#6B6578]"
            }`}
            onClick={() => setSection(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div>
        <PageHeader
          title="Configuración"
          description="El armado de la empresa, separado de la operación del día."
        />
        {blocked ? (
          <p className="text-sm text-[#6B6578]">
            Solo un administrador puede configurar la empresa.
          </p>
        ) : (
          <>
            {section === "cuentas" ? (
              <CashPosition
                showCreate
                showMovements={false}
                heading="Cuentas y cajas"
                lead="Alta y listado de cuentas."
              />
            ) : null}
            {section === "saldos" ? (
              <TreasuryPanel focus="opening" layout="drawers" initialDrawer="opening" />
            ) : null}
            {section === "clientes" ? <PartyLists embedded section="customers" /> : null}
            {section === "proveedores" ? <PartyLists embedded section="suppliers" /> : null}
            {section === "vendedores" ? (
              <>
                <PartyLists embedded section="sellers" />
                <CommissionsPanel mode="rates" />
              </>
            ) : null}
            {section === "auditoria" ? (
              <ModulePlaceholder
                moduleName="Auditoría"
                description="Auditoría global de eventos materiales: consulta por fecha, usuario, acción y entidad."
              />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
