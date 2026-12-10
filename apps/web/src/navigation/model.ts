export type AppRole = "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT";

export interface NavItem {
  to: string;
  label: string;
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
const configuracion: NavItem = { to: "/configuracion", label: "Configuración" };
const auditoria: NavItem = { to: "/auditoria", label: "Auditoría" };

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
    settings: role === "ADMIN" ? [configuracion] : role === "ACCOUNTANT" ? [auditoria] : [],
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
