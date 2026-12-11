import { createFileRoute } from "@tanstack/react-router";
import { CashPosition } from "../catalog/CashPosition.js";
import { CompanyPanel } from "../catalog/CompanyPanel.js";
import { PartnerList } from "../catalog/PartnerList.js";
import { PartyLists } from "../catalog/PartyLists.js";
import { CommissionsPanel } from "../commissions/CommissionsPanel.js";
import { isConfigSection } from "../navigation/model.js";
import { useSearchParam } from "../navigation/search.js";
import { TreasuryPanel } from "../treasury/TreasuryPanel.js";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";
import { UsersPanel } from "../access/UsersPanel.js";
import { TelegramPanel } from "../messaging/TelegramPanel.js";

export const Route = createFileRoute("/configuracion")({
  component: ConfiguracionPage,
});

function ConfiguracionPage() {
  const requested = useSearchParam("seccion");
  const section = isConfigSection(requested) ? requested : "cuentas";
  return (
    <div className="min-w-0">
      {section === "empresa" ? <CompanyPanel /> : null}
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
  );
}
