import { Link, useMatchRoute, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  FileText,
  Home,
  Landmark,
  LogOut,
  Menu,
  Percent,
  Plus,
  Receipt,
  Settings,
  ShoppingBag,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import {
  canAccess,
  createActionsFor,
  isRestrictedPath,
  navigationFor,
  roleLabel,
  type AppRole,
  type NavItem,
} from "../navigation/model.js";
import { isAppRole } from "../navigation/model.js";
import { Logo } from "./Logo.js";
import { RoleContext } from "./role.js";
import { Button, EmptyState } from "./ui/index.js";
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

const ICONS = {
  Inicio: Home,
  Comprobantes: FileText,
  Ventas: ShoppingBag,
  Gastos: Receipt,
  Tesorería: Landmark,
  Socios: Users,
  Comisiones: Percent,
  Configuración: Settings,
} as const;

export function Shell({
  children,
  session = loadShellSession,
  pendingReviews = loadPendingReviews,
}: ShellProps) {
  const matchRoute = useMatchRoute();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [actor, setActor] = useState<ShellSession | { status: "hidden" } | undefined>();
  const [pending, setPending] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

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
    setCreateOpen(false);
  }, [pathname]);

  const role = actor?.status === "ready" ? actor.role : null;
  const nav = navigationFor(role);
  const actions = createActionsFor(role);
  const workspaceName =
    (actor?.status === "ready" ? actor.workspaceName : undefined) ?? FALLBACK_WORKSPACE;
  const waiting = actor === undefined && isRestrictedPath(pathname);
  const denied = role !== null && !canAccess(role, pathname);

  return (
    <div className="min-h-screen bg-[#F8F5EF] font-sans text-[#1B1726]">
      {menuOpen ? (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-20 bg-[#1B1726]/30 md:hidden"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-60 flex-col border-r border-[#E5E0D8] bg-[#EFEBE4] px-3 py-4 transition-transform md:translate-x-0 ${
          menuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-2 pb-5">
          <Logo />
        </div>
        <nav
          aria-label="Navegación principal"
          className="flex flex-1 flex-col gap-6 overflow-y-auto"
        >
          <NavGroup
            title="Principal"
            items={nav.principal}
            pending={pending}
            matchRoute={matchRoute}
          />
          <NavGroup
            title="Operación"
            items={nav.operation}
            pending={null}
            matchRoute={matchRoute}
          />
          {nav.settings.length > 0 ? (
            <div className="mt-auto">
              <NavGroup
                title="Configuración"
                items={nav.settings}
                pending={null}
                matchRoute={matchRoute}
              />
            </div>
          ) : null}
        </nav>
        <div className="mt-4 border-t border-[#E5E0D8] px-2 pt-3 text-sm">
          <p className="font-semibold">{role === null ? "Sin sesión" : roleLabel(role)}</p>
          <p className="text-[#6B6578]">{workspaceName ?? "ControlPyme"}</p>
        </div>
      </aside>
      <div className="md:pl-60">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-[#E5E0D8] bg-[#F8F5EF]/95 px-4 backdrop-blur">
          <button
            type="button"
            className="rounded-lg p-2 md:hidden"
            aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <p className="truncate text-sm font-semibold">{workspaceName ?? "Mi empresa"}</p>
          <div className="ml-auto flex items-center gap-2">
            {role === null ? null : (
              <span className="hidden text-sm text-[#6B6578] sm:inline">{roleLabel(role)}</span>
            )}
            <button type="button" aria-label="Avisos" className="rounded-full p-2 text-[#6B6578]">
              <Bell size={18} />
            </button>
            {actions.length > 0 ? (
              <div className="relative">
                <Button
                  aria-expanded={createOpen}
                  aria-haspopup="menu"
                  onClick={() => setCreateOpen((open) => !open)}
                >
                  <Plus size={16} />
                  Nuevo
                </Button>
                {createOpen ? (
                  <div
                    role="menu"
                    aria-label="Crear"
                    className="absolute right-0 mt-2 w-56 rounded-xl border border-[#E5E0D8] bg-white p-1 shadow-lg"
                  >
                    {actions.map((action) => (
                      <a
                        key={action.id}
                        role="menuitem"
                        href={action.href}
                        className="block rounded-lg px-3 py-2 text-sm hover:bg-[#F6F6FF]"
                      >
                        {action.label}
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            {actor?.status === "ready" ? (
              <Button
                variant="secondary"
                aria-label="Cerrar sesión"
                onClick={() => {
                  void fetch("/auth/logout", {
                    method: "POST",
                    credentials: "same-origin",
                    headers: { "x-csrf-token": actor.csrfToken },
                  }).finally(() => {
                    window.location.assign("/auth/login");
                  });
                }}
              >
                <LogOut size={16} />
              </Button>
            ) : (
              <a href="/auth/login" className="text-sm font-semibold text-[#5B44DA]">
                Ingresar
              </a>
            )}
          </div>
        </header>
        <main className="px-4 py-6 md:px-8" role="main">
          <RoleContext.Provider value={actor === undefined ? undefined : role}>
            <ToastProvider>
              {waiting ? (
                <p className="text-sm text-[#6B6578]">Cargando…</p>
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

function NoAccess() {
  return (
    <div className="mx-auto max-w-lg">
      <EmptyState
        title="No tenés acceso a esta sección"
        detail="Tu usuario no usa esta pantalla. Si la necesitás, pedísela a un administrador."
      />
      <p className="mt-4 text-center">
        <Link to="/" className="text-sm font-semibold text-[#5B44DA]">
          Volver al inicio
        </Link>
      </p>
    </div>
  );
}

function NavGroup({
  title,
  items,
  pending,
  matchRoute,
}: {
  title: string;
  items: readonly NavItem[];
  pending: number | null;
  matchRoute: ReturnType<typeof useMatchRoute>;
}) {
  return (
    <div>
      <p className="px-2 pb-1 text-[11px] font-semibold tracking-wide text-[#6B6578] uppercase">
        {title}
      </p>
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => {
          const active = matchRoute({ to: item.to, fuzzy: false });
          const Icon = ICONS[item.label as keyof typeof ICONS] ?? Home;
          return (
            <li key={item.to}>
              <Link
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium ${
                  active ? "bg-white text-[#1B1726] shadow-sm" : "text-[#4E4859] hover:bg-white/70"
                }`}
              >
                <Icon size={16} />
                <span className="flex-1">{item.label}</span>
                {item.to === "/comprobantes" && pending !== null && pending > 0 ? (
                  <span className="rounded-full bg-[#6A4DFF] px-1.5 text-xs font-semibold text-white">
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
