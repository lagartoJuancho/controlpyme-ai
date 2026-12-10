import { useEffect, useState } from "react";
import "./catalog.css";
import { PartyCreateForm } from "./CreateForms.js";
import { createParty, loadPartyCatalog, loadWriteSession, type WriteSession } from "./load.js";
import { loadMessage } from "./messages.js";
import type { CatalogParty, CatalogSeller, LoadResult, PartyView } from "./types.js";

interface PartyListsProps {
  load?: () => Promise<PartyView>;
  session?: () => Promise<WriteSession>;
  createParty?: typeof createParty;
  section?: "all" | "customers" | "sellers" | "suppliers";
  embedded?: boolean;
}

export function PartyLists({
  load = loadPartyCatalog,
  session = loadWriteSession,
  createParty: saveParty = createParty,
  section = "all",
  embedded = false,
}: PartyListsProps) {
  const [view, setView] = useState<PartyView | undefined>();
  const [write, setWrite] = useState<WriteSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);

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
  }, [load, version]);

  useEffect(() => {
    let active = true;
    void session().then((next) => {
      if (active) {
        setWrite(next);
      }
    });
    return () => {
      active = false;
    };
  }, [session]);

  return (
    <div className="catalog-page">
      {embedded ? null : (
        <>
          <h1>Configuración</h1>
          <p className="catalog-lead">Clientes, vendedores y proveedores de la empresa.</p>
        </>
      )}
      {view === undefined ? <p className="catalog-message">Cargando catálogos…</p> : null}
      {write.status === "ready" ? (
        <>
          {section === "all" || section === "customers" ? (
            <PartyCreateForm
              legend="Nuevo cliente"
              submitLabel="Guardar cliente"
              role="customer"
              submit={(input) => saveParty(write.csrfToken, input)}
              onSaved={() => setVersion((current) => current + 1)}
            />
          ) : null}
          {section === "all" || section === "sellers" ? (
            <PartyCreateForm
              legend="Nuevo vendedor"
              submitLabel="Guardar vendedor"
              role="seller"
              submit={(input) => saveParty(write.csrfToken, input)}
              onSaved={() => setVersion((current) => current + 1)}
            />
          ) : null}
          {section === "all" || section === "suppliers" ? (
            <PartyCreateForm
              legend="Nuevo proveedor"
              submitLabel="Guardar proveedor"
              role="supplier"
              submit={(input) => saveParty(write.csrfToken, input)}
              onSaved={() => setVersion((current) => current + 1)}
            />
          ) : null}
        </>
      ) : null}
      {view === undefined ? null : (
        <>
          {section === "all" || section === "customers" ? (
            <PartySection
              title="Clientes"
              result={view.customers}
              empty="Todavía no hay clientes."
            />
          ) : null}
          {section === "all" || section === "sellers" ? (
            <SellerSection result={view.sellers} />
          ) : null}
          {section === "all" || section === "suppliers" ? (
            <PartySection
              title="Proveedores"
              result={view.suppliers}
              empty="Todavía no hay proveedores."
            />
          ) : null}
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
