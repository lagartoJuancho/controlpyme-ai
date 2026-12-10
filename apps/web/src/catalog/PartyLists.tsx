import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  Notice,
  PageHeader,
  SectionHeader,
  Table,
  Td,
  Th,
} from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import { PartyCreateForm } from "./CreateForms.js";
import { createParty, loadPartyCatalog, loadWriteSession, type WriteSession } from "./load.js";
import { loadMessage } from "./messages.js";
import type { CatalogParty, CatalogSeller, LoadResult, PartyView } from "./types.js";

const KINDS = [
  { section: "customers", role: "customer", title: "Clientes", singular: "cliente" },
  { section: "sellers", role: "seller", title: "Vendedores", singular: "vendedor" },
  { section: "suppliers", role: "supplier", title: "Proveedores", singular: "proveedor" },
] as const;

type Kind = (typeof KINDS)[number];

interface PartyListsProps {
  load?: () => Promise<PartyView>;
  session?: () => Promise<WriteSession>;
  createParty?: typeof createParty;
  section?: "all" | "customers" | "sellers" | "suppliers";
  /** Inside Configuración the create form opens in a drawer. */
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
  const [creating, setCreating] = useState<Kind | null>(null);
  const toast = useToast();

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

  const kinds = KINDS.filter((kind) => section === "all" || kind.section === section);
  const reload = () => setVersion((current) => current + 1);
  const form = (kind: Kind, onSaved: (message: string) => void) =>
    write.status === "ready" ? (
      <PartyCreateForm
        key={kind.role}
        legend={`Nuevo ${kind.singular}`}
        submitLabel={`Guardar ${kind.singular}`}
        role={kind.role}
        submit={(input) => saveParty(write.csrfToken, input)}
        onSaved={onSaved}
      />
    ) : null;

  return (
    <div className="grid gap-4">
      {embedded ? null : (
        <PageHeader
          title="Configuración"
          description="Clientes, vendedores y proveedores de la empresa."
        />
      )}
      {view === undefined ? <Notice>Cargando catálogos…</Notice> : null}
      {embedded ? null : kinds.map((kind) => form(kind, reload))}
      {view === undefined
        ? null
        : kinds.map((kind) => (
            <section key={kind.section} aria-label={kind.title}>
              <SectionHeader
                title={kind.title}
                {...(embedded && write.status === "ready"
                  ? {
                      actions: (
                        <Button onClick={() => setCreating(kind)}>+ Nuevo {kind.singular}</Button>
                      ),
                    }
                  : {})}
              />
              {kind.section === "sellers" ? (
                <SellerList result={view.sellers} />
              ) : (
                <PartyList
                  result={view[kind.section]}
                  empty={`Todavía no hay ${kind.title.toLowerCase()}.`}
                />
              )}
            </section>
          ))}
      <Drawer
        open={creating !== null}
        title={creating === null ? "" : `Nuevo ${creating.singular}`}
        onClose={() => setCreating(null)}
      >
        {creating === null
          ? null
          : form(creating, (message) => {
              setCreating(null);
              toast(message);
              reload();
            })}
      </Drawer>
    </div>
  );
}

function PartyList({ result, empty }: { result: LoadResult<CatalogParty[]>; empty: string }) {
  if (result.status !== "ok") {
    return <Notice>{loadMessage(result)}</Notice>;
  }
  if (result.data.length === 0) {
    return <EmptyState title={empty} />;
  }
  return (
    <Table label="Listado">
      <thead>
        <tr>
          <Th>Nombre</Th>
          <Th>Identificación fiscal</Th>
          <Th>Estado</Th>
        </tr>
      </thead>
      <tbody>
        {result.data.map((party) => (
          <tr key={party.partyId}>
            <Td>{party.displayName}</Td>
            <Td>{party.taxId ?? "Sin identificación"}</Td>
            <Td>
              <StatusBadge status={party.status} />
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function SellerList({ result }: { result: LoadResult<CatalogSeller[]> }) {
  if (result.status !== "ok") {
    return <Notice>{loadMessage(result)}</Notice>;
  }
  if (result.data.length === 0) {
    return <EmptyState title="Todavía no hay vendedores." />;
  }
  return (
    <Table label="Vendedores">
      <thead>
        <tr>
          <Th>Nombre</Th>
          <Th>Identificación fiscal</Th>
          <Th>Estado</Th>
          <Th>Usuario</Th>
        </tr>
      </thead>
      <tbody>
        {result.data.map((seller) => (
          <tr key={seller.partyId}>
            <Td>{seller.displayName}</Td>
            <Td>{seller.taxId ?? "Sin identificación"}</Td>
            <Td>
              <StatusBadge status={seller.status} />
            </Td>
            <Td>{seller.userId === null ? "Sin usuario" : "Con usuario"}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function StatusBadge({ status }: { status: CatalogParty["status"] }) {
  return (
    <Badge tone={status === "active" ? "success" : "neutral"}>
      {status === "active" ? "Activo" : "Inactivo"}
    </Badge>
  );
}
