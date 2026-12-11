import { createFileRoute } from "@tanstack/react-router";
import {
  Landmark,
  Percent,
  Scale,
  ScrollText,
  Send,
  Store,
  Truck,
  UserCog,
  Users,
} from "lucide-react";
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
import { TelegramPanel } from "../messaging/TelegramPanel.js";

const SECTIONS = [
  { id: "cuentas", label: "Cuentas y cajas", icon: Landmark },
  { id: "saldos", label: "Saldos iniciales", icon: Scale },
  { id: "clientes", label: "Clientes", icon: Store },
  { id: "proveedores", label: "Proveedores", icon: Truck },
  { id: "vendedores", label: "Vendedores y comisiones", icon: Percent },
  { id: "socios", label: "Socios", icon: Users },
  { id: "auditoria", label: "Auditoría", icon: ScrollText },
  { id: "usuarios", label: "Usuarios", icon: UserCog },
  { id: "telegram", label: "Telegram", icon: Send },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

const GROUPS: readonly { title: string; ids: readonly SectionId[] }[] = [
  { title: "Dinero", ids: ["cuentas", "saldos"] },
  { title: "Catálogos", ids: ["clientes", "proveedores", "vendedores", "socios"] },
  { title: "Equipo y control", ids: ["usuarios", "telegram", "auditoria"] },
];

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
      <div className="grid items-start gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav
          aria-label="Configuración"
          className="flex flex-wrap content-start gap-1 lg:sticky lg:top-24 lg:flex-col lg:rounded-2xl lg:border lg:border-line lg:bg-surface lg:p-1.5 lg:shadow-xs"
        >
          {GROUPS.map((group) => (
            <div key={group.title} className="contents lg:block">
              <p className="hidden px-3 pt-2.5 pb-1.5 text-micro text-ink-3 uppercase lg:block">
                {group.title}
              </p>
              {SECTIONS.filter((item) => group.ids.includes(item.id)).map((item) => {
                const active = section === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    className={`relative flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-body font-medium transition-colors focus-visible:shadow-focus focus-visible:outline-none ${
                      active
                        ? "bg-accent-tint text-ink"
                        : "text-ink-2 hover:bg-surface-hover hover:text-ink"
                    }`}
                    onClick={() => setSection(item.id)}
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-accent"
                      />
                    ) : null}
                    <Icon
                      size={16}
                      aria-hidden="true"
                      className={active ? "text-accent" : "text-ink-3"}
                    />
                    {item.label}
                  </button>
                );
              })}
            </div>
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
    </div>
  );
}
