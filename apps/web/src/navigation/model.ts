export type AppRole = "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT";

export interface NavItem {
  to: string;
  label: string;
  /** Configuración section. The link keeps `?seccion=` so existing URLs stay valid. */
  section?: string;
}

export interface CreateAction {
  id: string;
  label: string;
  href: string;
}

const inicio: NavItem = { to: "/", label: "Inicio" };
const comprobantes: NavItem = { to: "/comprobantes", label: "Comprobantes" };
const ventas: NavItem = { to: "/ventas", label: "Ventas" };
const gastos: NavItem = { to: "/gastos", label: "Gastos" };
const tesoreria: NavItem = { to: "/tesoreria", label: "Tesorería" };
const socios: NavItem = { to: "/socios", label: "Socios" };
const comisiones: NavItem = { to: "/comisiones", label: "Comisiones" };
const auditoria: NavItem = { to: "/auditoria", label: "Auditoría" };

/** Sections of Configuración. The short label is the sidebar; `title` is the top bar. */
export const CONFIG_SECTIONS = [
  { id: "empresa", label: "Empresa", title: "Empresa" },
  { id: "cuentas", label: "Cuentas", title: "Cuentas y cajas" },
  { id: "saldos", label: "Saldos", title: "Saldos" },
  { id: "clientes", label: "Clientes", title: "Clientes" },
  { id: "proveedores", label: "Proveedores", title: "Proveedores" },
  { id: "vendedores", label: "Vendedores", title: "Vendedores" },
  { id: "socios", label: "Socios", title: "Socios" },
  { id: "usuarios", label: "Usuarios", title: "Usuarios" },
  { id: "telegram", label: "Telegram", title: "Telegram" },
  { id: "auditoria", label: "Auditoría", title: "Auditoría" },
] as const;

export type ConfigSectionId = (typeof CONFIG_SECTIONS)[number]["id"];

export function isConfigSection(value: string | null): value is ConfigSectionId {
  return CONFIG_SECTIONS.some((section) => section.id === value);
}

export function configSectionFromSearch(search: string): ConfigSectionId {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  const id = new URLSearchParams(raw).get("seccion");
  return isConfigSection(id) ? id : "cuentas";
}

const SCREEN_TITLES: Record<string, string> = {
  "/": "Inicio",
  "/comprobantes": "Comprobantes",
  "/documentos": "Comprobantes",
  "/revision": "Comprobantes",
  "/ventas": "Ventas",
  "/gastos": "Gastos",
  "/tesoreria": "Tesorería",
  "/caja": "Tesorería",
  "/cheques": "Tesorería",
  "/socios": "Socios",
  "/comisiones": "Comisiones",
  "/auditoria": "Auditoría",
  "/forecast": "Forecast",
  "/impuestos": "Impuestos",
};

/** Title shown in the top bar for the current screen. */
export function sectionTitle(pathname: string, search: string): string {
  if (pathname === "/configuracion") {
    const id = configSectionFromSearch(search);
    return CONFIG_SECTIONS.find((section) => section.id === id)?.title ?? "Cuentas y cajas";
  }
  return SCREEN_TITLES[pathname] ?? "ControlPyme";
}

/** Page-level help that used to sit under the screen title. Null when the screen has none. */
export function sectionHelp(pathname: string, role: AppRole | null): string | null {
  if (pathname === "/comprobantes" || pathname === "/documentos" || pathname === "/revision") {
    return role === "SELLER" || role === "OWNER"
      ? "Subí y consultá comprobantes."
      : "Bandeja única para revisar, vincular y consultar comprobantes.";
  }
  if (pathname === "/ventas") {
    return "Ventas confirmadas y lo que todavía falta cobrar.";
  }
  if (pathname === "/gastos") {
    return "Gastos confirmados y lo que todavía falta pagar.";
  }
  if (pathname === "/tesoreria" || pathname === "/caja" || pathname === "/cheques") {
    return "Saldos, movimientos y cheques. El alta de cuentas está en Configuración.";
  }
  if (pathname === "/socios") {
    return "Retiros de socios en pesos, con la cotización del dólar blue cuando existe.";
  }
  if (pathname === "/comisiones") {
    return "Comisiones de vendedores sobre el neto de la venta confirmada, sin IVA. El porcentaje queda guardado en la venta.";
  }
  return null;
}

export function isAppRole(role: unknown): role is AppRole {
  return (
    role === "ADMIN" ||
    role === "OPERATOR" ||
    role === "OWNER" ||
    role === "SELLER" ||
    role === "ACCOUNTANT"
  );
}

export function roleLabel(role: AppRole): string {
  if (role === "ADMIN") {
    return "Administrador";
  }
  if (role === "ACCOUNTANT") {
    return "Contadora / Contador";
  }
  if (role === "OPERATOR") {
    return "Operador";
  }
  if (role === "OWNER") {
    return "Dueño";
  }
  return "Vendedor";
}

export function navigationFor(role: AppRole | null): {
  principal: NavItem[];
  operation: NavItem[];
  settings: NavItem[];
} {
  if (role === "SELLER" || role === null) {
    return {
      principal: [inicio, comprobantes],
      operation: [ventas, comisiones],
      settings: [],
    };
  }
  return {
    principal: [inicio, comprobantes],
    operation: [ventas, gastos, tesoreria, socios, comisiones],
    settings:
      role === "ADMIN"
        ? CONFIG_SECTIONS.map((section) => ({
            to: "/configuracion",
            label: section.label,
            section: section.id,
          }))
        : role === "ACCOUNTANT"
          ? [auditoria]
          : [],
  };
}

const OFFICE_ONLY = [
  "/gastos",
  "/tesoreria",
  "/caja",
  "/cheques",
  "/socios",
  "/impuestos",
  "/forecast",
];
const SETTINGS_ONLY = ["/configuracion"];
const AUDIT_ONLY = ["/auditoria"];

function under(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Screens that wait for the role before rendering, so they never fetch what it cannot see. */
export function isRestrictedPath(pathname: string): boolean {
  return (
    under(pathname, OFFICE_ONLY) || under(pathname, SETTINGS_ONLY) || under(pathname, AUDIT_ONLY)
  );
}

/** UI guard only. The API is the authority and keeps enforcing every permission. */
export function canAccess(role: AppRole, pathname: string): boolean {
  if (under(pathname, SETTINGS_ONLY)) {
    return role === "ADMIN";
  }
  if (under(pathname, AUDIT_ONLY)) {
    return role === "ADMIN" || role === "ACCOUNTANT";
  }
  return role !== "SELLER" || !under(pathname, OFFICE_ONLY);
}

export function createActionsFor(role: AppRole | null): CreateAction[] {
  const venta = { id: "venta", label: "Venta", href: "/ventas?nuevo=venta" };
  const gasto = { id: "gasto", label: "Gasto", href: "/gastos?nuevo=gasto" };
  const cobro = { id: "cobro", label: "Cobro", href: "/ventas?nuevo=cobro" };
  const pago = { id: "pago", label: "Pago", href: "/gastos?nuevo=pago" };
  const retiro = { id: "retiro", label: "Retiro de socio", href: "/socios?nuevo=retiro" };
  const transferencia = {
    id: "transferencia",
    label: "Transferencia",
    href: "/tesoreria?nuevo=transferencia",
  };
  const comprobante = {
    id: "comprobante",
    label: "Subir comprobante",
    href: "/comprobantes?nuevo=subir",
  };
  if (role === "ADMIN") {
    return [venta, gasto, cobro, pago, retiro, transferencia, comprobante];
  }
  if (role === "OPERATOR") {
    return [gasto, pago, retiro, transferencia, comprobante];
  }
  if (role === "SELLER") {
    return [venta, cobro, comprobante];
  }
  return [];
}
