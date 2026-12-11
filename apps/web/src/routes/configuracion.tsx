import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CashPosition } from "../catalog/CashPosition.js";
import { PartnerList } from "../catalog/PartnerList.js";
import { PartyLists } from "../catalog/PartyLists.js";
import { PageHeader, Tabs } from "../components/ui/index.js";
import { CommissionsPanel } from "../commissions/CommissionsPanel.js";
import { useSearchParam } from "../navigation/search.js";
import { TreasuryPanel } from "../treasury/TreasuryPanel.js";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";
import { UsersPanel } from "../access/UsersPanel.js";
import { TelegramPanel } from "../messaging/TelegramPanel.js";

const SECTIONS = [
  { id: "cuentas", label: "Cuentas" },
  { id: "saldos", label: "Saldos" },
  { id: "clientes", label: "Clientes" },
  { id: "proveedores", label: "Proveedores" },
  { id: "vendedores", label: "Vendedores" },
  { id: "socios", label: "Socios" },
  { id: "usuarios", label: "Usuarios" },
  { id: "telegram", label: "Telegram" },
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
  return (
    <div>
      <PageHeader
        title="Configuración"
        description="El armado de la empresa, separado de la operación del día."
      />
      <Tabs
        label="Configuración"
        value={section}
        scroll
        onChange={(id) => {
          if (SECTIONS.some((item) => item.id === id)) {
            setSection(id as SectionId);
          }
        }}
        tabs={SECTIONS}
      />
      <div className="mt-5 min-w-0">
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
          <div className="grid gap-8">
            <PartyLists embedded section="sellers" />
            <CommissionsPanel mode="rates" />
          </div>
        ) : null}
        {section === "socios" ? <PartnerList /> : null}
        {section === "usuarios" ? <UsersPanel /> : null}
        {section === "telegram" ? <TelegramPanel /> : null}
        {section === "auditoria" ? (
          <ModulePlaceholder
            moduleName="Auditoría"
            description="Auditoría global de eventos materiales: consulta por fecha, usuario, acción y entidad."
          />
        ) : null}
      </div>
    </div>
  );
}
