import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CashPosition } from "../catalog/CashPosition.js";
import { PartnerList } from "../catalog/PartnerList.js";
import { PartyLists } from "../catalog/PartyLists.js";
import { PageHeader } from "../components/ui/index.js";
import { CommissionsPanel } from "../commissions/CommissionsPanel.js";
import { useSearchParam } from "../navigation/search.js";
import { TreasuryPanel } from "../treasury/TreasuryPanel.js";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";
import { UsersPanel } from "../access/UsersPanel.js";

const SECTIONS = [
  { id: "cuentas", label: "Cuentas y cajas" },
  { id: "saldos", label: "Saldos iniciales" },
  { id: "clientes", label: "Clientes" },
  { id: "proveedores", label: "Proveedores" },
  { id: "vendedores", label: "Vendedores y comisiones" },
  { id: "socios", label: "Socios" },
  { id: "auditoria", label: "Auditoría" },
  { id: "usuarios", label: "Usuarios" },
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
  return (
    <div>
      <PageHeader
        title="Configuración"
        description="El armado de la empresa, separado de la operación del día."
      />
      <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Configuración" className="flex flex-wrap content-start gap-1 lg:flex-col">
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={section === item.id ? "page" : undefined}
              className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${
                section === item.id ? "bg-white text-[#4B39B1] shadow-sm" : "text-[#6B6578]"
              }`}
              onClick={() => setSection(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          {section === "cuentas" ? (
            <CashPosition
              showCreate
              createInDrawer
              showMovements={false}
              heading="Cuentas y cajas"
              lead="Alta y listado de cuentas."
            />
          ) : null}
          {section === "saldos" ? <TreasuryPanel focus="opening" layout="drawers" /> : null}
          {section === "clientes" ? <PartyLists embedded section="customers" /> : null}
          {section === "proveedores" ? <PartyLists embedded section="suppliers" /> : null}
          {section === "vendedores" ? (
            <div className="grid gap-6">
              <PartyLists embedded section="sellers" />
              <CommissionsPanel mode="rates" />
            </div>
          ) : null}
          {section === "socios" ? <PartnerList /> : null}
          {section === "usuarios" ? <UsersPanel /> : null}
          {section === "auditoria" ? (
            <ModulePlaceholder
              moduleName="Auditoría"
              description="Auditoría global de eventos materiales: consulta por fecha, usuario, acción y entidad."
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
