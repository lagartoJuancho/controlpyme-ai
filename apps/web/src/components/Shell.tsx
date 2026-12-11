import { Link, useMatchRoute, useRouterState } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  BadgePercent,
  Bell,
  Building2,
  FileText,
  FileUp,
  HandCoins,
  Home,
  Landmark,
  LogOut,
  Menu,
  Percent,
  Plus,
  Receipt,
  Scale,
  ScrollText,
  Send,
  ShoppingBag,
  Store,
  Truck,
  UserCog,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  canAccess,
  configSectionFromSearch,
  createActionsFor,
  isRestrictedPath,
  navigationFor,
  roleLabel,
  sectionHelp,
  sectionTitle,
  type AppRole,
  type NavItem,
} from "../navigation/model.js";
import { isAppRole } from "../navigation/model.js";
import { Logo } from "./Logo.js";
import { RoleContext } from "./role.js";
import { Button, EmptyState, IconButton, InfoTooltip } from "./ui/index.js";
import { ToastProvider } from "./ui/toast.js";

interface ShellSession {
  status: "ready";
  role: AppRole;
  csrfToken: string;
  workspaceName?: string;
}

/** Used only when /auth/me has no workspace name. The API sends the database name when it has one. */
const FALLBACK_WORKSPACE: string | undefined = import.meta.env["VITE_WORKSPACE_NAME"] || undefined;

interface ShellProps {
  children: ReactNode;
  session?: () => Promise<ShellSession | { status: "hidden" }>;
  pendingReviews?: (role: AppRole) => Promise<number | null>;
}

async function loadShellSession(): Promise<ShellSession | { status: "hidden" }> {
  try {
    const response = await fetch("/auth/me", { credentials: "same-origin" });
    if (!response.ok) {
      return { status: "hidden" };
    }
    const body = (await response.json()) as {
      role?: unknown;
      csrfToken?: unknown;
      workspaceName?: unknown;
    };
    if (isAppRole(body.role) && typeof body.csrfToken === "string" && body.csrfToken.length > 0) {
      return {
        status: "ready",
        role: body.role,
        csrfToken: body.csrfToken,
        ...(typeof body.workspaceName === "string" && body.workspaceName.length > 0
          ? { workspaceName: body.workspaceName }
          : {}),
      };
    }
    return { status: "hidden" };
  } catch {
    return { status: "hidden" };
  }
}

async function loadPendingReviews(role: AppRole): Promise<number | null> {
  if (role !== "ADMIN" && role !== "OPERATOR") {
    return null;
  }
  try {
    const response = await fetch("/documents/reviews", { credentials: "same-origin" });
    if (!response.ok) {
      return null;
    }
    const body = (await response.json()) as unknown;
    return Array.isArray(body) ? body.length : null;
  } catch {
    return null;
  }
}

const ICONS: Record<string, LucideIcon> = {
  Inicio: Home,
  Comprobantes: FileText,
  Ventas: ShoppingBag,
  Gastos: Receipt,
  Tesorería: Landmark,
  Socios: Users,
  Comisiones: Percent,
  Empresa: Building2,
  Cuentas: Landmark,
  Saldos: Scale,
  Clientes: Store,
  Proveedores: Truck,
  Vendedores: BadgePercent,
  Usuarios: UserCog,
  Telegram: Send,
  Auditoría: ScrollText,
};

const CREATE_ICONS: Record<string, LucideIcon> = {
  venta: ShoppingBag,
  gasto: Receipt,
  cobro: HandCoins,
  pago: Wallet,
  retiro: Users,
  transferencia: ArrowLeftRight,
  comprobante: FileUp,
};

export function Shell({
  children,
  session = loadShellSession,
  pendingReviews = loadPendingReviews,
}: ShellProps) {
  const matchRoute = useMatchRoute();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const search = useRouterState({ select: (state) => state.location.searchStr });
  const [actor, setActor] = useState<ShellSession | { status: "hidden" } | undefined>();
  const [pending, setPending] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void session().then((next) => {
      if (active) {
        setActor(next);
      }
    });
    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    if (actor?.status !== "ready") {
      return;
    }
    let active = true;
    void pendingReviews(actor.role).then((count) => {
      if (active) {
        setPending(count);
      }
    });
    return () => {
      active = false;
    };
  }, [actor, pendingReviews]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const role = actor?.status === "ready" ? actor.role : null;
  const nav = navigationFor(role);
  const actions = createActionsFor(role);
  const workspaceName =
    (actor?.status === "ready" ? actor.workspaceName : undefined) ?? FALLBACK_WORKSPACE;
  const brand = workspaceName ?? "ControlPyme";
  const title = sectionTitle(pathname, search);
  const help = sectionHelp(pathname, role);
  const waiting = actor === undefined && isRestrictedPath(pathname);
  const denied = role !== null && !canAccess(role, pathname);

  return (
    <div className="min-h-screen bg-paper font-sans text-ink">
      {menuOpen ? (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-20 animate-fade-in bg-ink/30 md:hidden"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-line bg-paper-deep transition-transform duration-200 ease-out-soft md:translate-x-0 ${
          menuOpen ? "translate-x-0 shadow-lg" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 min-w-0 items-center gap-2.5 px-4">
          <Logo withWordmark={false} />
          <p className="min-w-0 truncate text-body font-semibold text-ink">{brand}</p>
        </div>
        <nav
          aria-label="Navegación principal"
          className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 pt-3 pb-4"
        >
          <NavGroup
            title="Principal"
            items={nav.principal}
            pending={pending}
            pathname={pathname}
            search={search}
            matchRoute={matchRoute}
          />
          <NavGroup
            title="Operación"
            items={nav.operation}
            pending={null}
            pathname={pathname}
            search={search}
            matchRoute={matchRoute}
          />
          {nav.settings.length > 0 ? (
            <NavGroup
              title="Configuración"
              items={nav.settings}
              pending={null}
              pathname={pathname}
              search={search}
              matchRoute={matchRoute}
            />
          ) : null}
        </nav>
        <SessionFoot role={role} />
      </aside>
      <div className="md:pl-64">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-line bg-paper/85 px-4 backdrop-blur-md md:px-8">
          <div className="md:hidden">
            <IconButton
              label={menuOpen ? "Cerrar menú" : "Abrir menú"}
              icon={menuOpen ? X : Menu}
              onClick={() => setMenuOpen((open) => !open)}
            />
          </div>
          <div className="flex min-w-0 items-center gap-1">
            <h1 className="min-w-0 truncate text-body font-semibold text-ink">{title}</h1>
            {help === null ? null : <InfoTooltip text={help} />}
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            {role === null ? null : (
              <span className="mr-1 hidden rounded-full border border-line bg-surface px-2.5 py-1 text-caption font-semibold text-ink-2 sm:inline">
                {roleLabel(role)}
              </span>
            )}
            <IconButton label="Avisos" icon={Bell} />
            {actions.length > 0 ? <CreateMenu actions={actions} /> : null}
            {actor?.status === "ready" ? (
              <IconButton
                label="Cerrar sesión"
                icon={LogOut}
                onClick={() => {
                  void fetch("/auth/logout", {
                    method: "POST",
                    credentials: "same-origin",
                    headers: { "x-csrf-token": actor.csrfToken },
                  }).finally(() => {
                    window.location.assign("/auth/login");
                  });
                }}
              />
            ) : (
              <a href="/auth/login" className="link ml-2 text-body-sm">
                Ingresar
              </a>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-[96rem] px-4 py-5 md:px-8 md:py-6" role="main">
          <RoleContext.Provider value={actor === undefined ? undefined : role}>
            <ToastProvider>
              {waiting ? (
                <p className="text-body-sm text-ink-3">Cargando…</p>
              ) : denied ? (
                <NoAccess />
              ) : (
                children
              )}
            </ToastProvider>
          </RoleContext.Provider>
        </main>
      </div>
    </div>
  );
}

/** "Nuevo" in the top bar: the quick entry point for every operation the role can create. */
function CreateMenu({ actions }: { actions: ReturnType<typeof createActionsFor> }) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: MouseEvent) {
      if (!container.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={container} className="relative ml-1">
      <Button
        size="sm"
        icon={Plus}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
      >
        Nuevo
      </Button>
      {open ? (
        <div
          role="menu"
          aria-label="Crear"
          className="absolute right-0 mt-2 w-60 animate-pop-in rounded-xl border border-line bg-surface p-1.5 shadow-lg"
        >
          <p className="px-2.5 pt-1 pb-1.5 text-micro text-ink-3 uppercase">Registrar</p>
          {actions.map((action) => {
            const Icon = CREATE_ICONS[action.id] ?? Plus;
            return (
              <a
                key={action.id}
                role="menuitem"
                href={action.href}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-body text-ink-2 transition-colors hover:bg-accent-tint hover:text-ink focus-visible:bg-accent-tint focus-visible:outline-none"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-surface-sunken text-ink-3"
                >
                  <Icon size={14} />
                </span>
                {action.label}
              </a>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function SessionFoot({ role }: { role: AppRole | null }) {
  return (
    <div className="border-t border-line px-4 py-3">
      <p className="truncate text-caption text-ink-3">
        {role === null ? "Sin sesión" : roleLabel(role)}
      </p>
    </div>
  );
}

function itemActive(
  item: NavItem,
  pathname: string,
  search: string,
  matchRoute: ReturnType<typeof useMatchRoute>,
): boolean {
  if (item.section !== undefined) {
    return pathname === "/configuracion" && configSectionFromSearch(search) === item.section;
  }
  return Boolean(matchRoute({ to: item.to, fuzzy: false }));
}

function NoAccess() {
  return (
    <div className="mx-auto max-w-lg pt-10">
      <EmptyState
        title="No tenés acceso a esta sección"
        detail="Tu usuario no usa esta pantalla. Si la necesitás, pedísela a un administrador."
        action={
          <Link to="/" className="link text-body-sm">
            Volver al inicio
          </Link>
        }
      />
    </div>
  );
}

function NavGroup({
  title,
  items,
  pending,
  pathname,
  search,
  matchRoute,
}: {
  title: string;
  items: readonly NavItem[];
  pending: number | null;
  pathname: string;
  search: string;
  matchRoute: ReturnType<typeof useMatchRoute>;
}) {
  return (
    <div>
      <p className="px-3 pb-2 text-micro text-ink-3 uppercase">{title}</p>
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => {
          const active = itemActive(item, pathname, search, matchRoute);
          const Icon = ICONS[item.label] ?? Home;
          return (
            <li key={item.section ?? item.to}>
              <Link
                to={item.to}
                search={item.section === undefined ? undefined : { seccion: item.section }}
                aria-current={active ? "page" : undefined}
                aria-label={item.section === "socios" ? "Socios de la empresa" : undefined}
                className={`group relative flex h-9 items-center gap-2.5 rounded-lg px-3 text-body font-medium transition-colors duration-150 focus-visible:shadow-focus focus-visible:outline-none ${
                  active
                    ? "bg-surface text-ink shadow-sm ring-1 ring-line"
                    : "text-ink-2 hover:bg-surface/60 hover:text-ink"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-2 bottom-2 -left-3 w-[3px] rounded-r-full bg-accent transition-opacity ${
                    active ? "opacity-100" : "opacity-0"
                  }`}
                />
                <Icon
                  size={17}
                  strokeWidth={active ? 2.1 : 1.8}
                  aria-hidden="true"
                  className={active ? "text-accent" : "text-ink-3 group-hover:text-ink-2"}
                />
                <span className="flex-1">{item.label}</span>
                {item.to === "/comprobantes" && pending !== null && pending > 0 ? (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-caption font-semibold text-white tabular-nums">
                    {pending}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
