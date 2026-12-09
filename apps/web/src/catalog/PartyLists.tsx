import { useEffect, useState } from "react";
import "./catalog.css";
import { loadPartyCatalog } from "./load.js";
import { loadMessage } from "./messages.js";
import type { CatalogParty, CatalogSeller, LoadResult, PartyView } from "./types.js";

interface PartyListsProps {
  load?: () => Promise<PartyView>;
}

export function PartyLists({ load = loadPartyCatalog }: PartyListsProps) {
  const [view, setView] = useState<PartyView | undefined>();

  useEffect(() => {
    let active = true;
    void load().then((next) => {
      if (active) {
        setView(next);
      }
    });
    return () => {
      active = false;
    };
  }, [load]);

  return (
    <div className="catalog-page">
      <h1>Configuración</h1>
      <p className="catalog-lead">Clientes, vendedores y proveedores de la empresa.</p>
      {view === undefined ? <p className="catalog-message">Cargando catálogos…</p> : null}
      {view === undefined ? null : (
        <>
          <PartySection title="Clientes" result={view.customers} empty="Todavía no hay clientes." />
          <SellerSection result={view.sellers} />
          <PartySection
            title="Proveedores"
            result={view.suppliers}
            empty="Todavía no hay proveedores."
          />
        </>
      )}
      <p className="catalog-note">Usuarios, IVA y categorías siguen en construcción.</p>
    </div>
  );
}

function PartySection({
  title,
  result,
  empty,
}: {
  title: string;
  result: LoadResult<CatalogParty[]>;
  empty: string;
}) {
  return (
    <section className="catalog-section" aria-label={title}>
      <h2>{title}</h2>
      {result.status !== "ok" ? <p className="catalog-message">{loadMessage(result)}</p> : null}
      {result.status === "ok" && result.data.length === 0 ? (
        <p className="catalog-message">{empty}</p>
      ) : null}
      {result.status === "ok" && result.data.length > 0 ? <PartyTable rows={result.data} /> : null}
    </section>
  );
}

function SellerSection({ result }: { result: LoadResult<CatalogSeller[]> }) {
  return (
    <section className="catalog-section" aria-label="Vendedores">
      <h2>Vendedores</h2>
      {result.status !== "ok" ? <p className="catalog-message">{loadMessage(result)}</p> : null}
      {result.status === "ok" && result.data.length === 0 ? (
        <p className="catalog-message">Todavía no hay vendedores.</p>
      ) : null}
      {result.status === "ok" && result.data.length > 0 ? (
        <table className="catalog-table">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Identificación fiscal</th>
              <th>Estado</th>
              <th>Usuario</th>
            </tr>
          </thead>
          <tbody>
            {result.data.map((seller) => (
              <tr key={seller.partyId}>
                <td>{seller.displayName}</td>
                <td>{seller.taxId ?? "Sin identificación"}</td>
                <td>{seller.status === "active" ? "Activo" : "Inactivo"}</td>
                <td>{seller.userId === null ? "Sin usuario" : "Con usuario"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}

function PartyTable({ rows }: { rows: CatalogParty[] }) {
  return (
    <table className="catalog-table">
      <thead>
        <tr>
          <th>Nombre</th>
          <th>Identificación fiscal</th>
          <th>Estado</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((party) => (
          <tr key={party.partyId}>
            <td>{party.displayName}</td>
            <td>{party.taxId ?? "Sin identificación"}</td>
            <td>{party.status === "active" ? "Activo" : "Inactivo"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
