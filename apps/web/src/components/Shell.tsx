import { Link, useMatchRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import "./Shell.css";

interface NavItem {
  path: string;
  label: string;
}

const NAV_GROUPS = [
  {
    title: "Posición y trabajo",
    items: [
      { path: "/", label: "Inicio" },
      { path: "/revision", label: "Revisión" },
    ],
  },
  {
    title: "Ciclo comercial",
    items: [
      { path: "/ventas", label: "Ventas" },
      { path: "/gastos", label: "Gastos" },
    ],
  },
  {
    title: "Obligaciones y socios",
    items: [
      { path: "/caja", label: "Caja" },
      { path: "/cheques", label: "Cheques" },
      { path: "/forecast", label: "Forecast" },
      { path: "/comisiones", label: "Comisiones" },
      { path: "/impuestos", label: "Impuestos" },
      { path: "/socios", label: "Socios" },
    ],
  },
  {
    title: "Respaldo y administración",
    items: [
      { path: "/documentos", label: "Documentos" },
      { path: "/auditoria", label: "Auditoría" },
      { path: "/configuracion", label: "Configuración" },
    ],
  },
] as const;

interface ShellProps {
  children: ReactNode;
}

export function Shell({ children }: ShellProps) {
  const matchRoute = useMatchRoute();

  return (
    <div className="shell">
      <aside className="sidebar" role="navigation" aria-label="Navegación principal">
        <div className="sidebar-header">
          <h1 className="sidebar-title">ControlPyme AI</h1>
        </div>
        <nav className="sidebar-nav">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="nav-group">
              <div className="nav-group-title">{group.title}</div>
              <ul className="nav-list">
                {group.items.map((item) => {
                  const isActive = matchRoute({ to: item.path, fuzzy: false });
                  return (
                    <li key={item.path}>
                      <Link
                        to={item.path}
                        className="nav-link"
                        aria-current={isActive ? "page" : undefined}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
      <main className="main-content" role="main">
        {children}
      </main>
    </div>
  );
}
