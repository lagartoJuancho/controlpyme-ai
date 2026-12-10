import { useEffect, useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  Input,
  Notice,
  SectionHeader,
  Table,
  Td,
  Th,
} from "../components/ui/index.js";
import { loadTreasuryPartners } from "../treasury/load.js";
import { createPartner, loadWriteSession, type WriteSession } from "./load.js";
import { loadMessage } from "./messages.js";
import type { CatalogParty, LoadResult } from "./types.js";

/** Read only: the API has no way to create or edit partners yet. */
export function PartnerList({
  load = loadTreasuryPartners,
}: {
  load?: () => Promise<LoadResult<CatalogParty[]>>;
}) {
  const [partners, setPartners] = useState<LoadResult<CatalogParty[]> | undefined>();
  const [write, setWrite] = useState<WriteSession>({ status: "hidden" });
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void load().then((next) => {
      if (active) {
        setPartners(next);
      }
    });
    void loadWriteSession().then((next) => {
      if (active) {
        setWrite(next);
      }
    });
    return () => {
      active = false;
    };
  }, [load, version]);

  return (
    <section aria-label="Socios">
      <div className="flex items-center justify-between gap-3">
        <SectionHeader title="Socios" />
        {write.status === "ready" ? (
          <Button onClick={() => setOpen(true)}>+ Nuevo socio</Button>
        ) : null}
      </div>
      {partners === undefined ? (
        <Notice>Cargando socios…</Notice>
      ) : partners.status !== "ok" ? (
        <Notice>{loadMessage(partners)}</Notice>
      ) : partners.data.length === 0 ? (
        <EmptyState title="Todavía no hay socios." />
      ) : (
        <Table label="Socios">
          <thead>
            <tr>
              <Th>Nombre</Th>
              <Th>Identificación fiscal</Th>
              <Th>Estado</Th>
            </tr>
          </thead>
          <tbody>
            {partners.data.map((partner) => (
              <tr key={partner.partyId}>
                <Td>{partner.displayName}</Td>
                <Td>{partner.taxId ?? "Sin identificación"}</Td>
                <Td>
                  <Badge tone={partner.status === "active" ? "success" : "neutral"}>
                    {partner.status === "active" ? "Activo" : "Inactivo"}
                  </Badge>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {write.status === "ready" ? (
        <PartnerForm
          open={open}
          csrfToken={write.csrfToken}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            setVersion((current) => current + 1);
          }}
        />
      ) : null}
    </section>
  );
}

function PartnerForm({
  open,
  csrfToken,
  onClose,
  onSaved,
}: {
  open: boolean;
  csrfToken: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    const outcome = await createPartner(csrfToken, {
      partyId: crypto.randomUUID(),
      idempotencyKey: crypto.randomUUID(),
      displayName: name.trim(),
      ...(taxId.trim() === "" ? {} : { taxId: taxId.trim() }),
    });
    if (outcome !== "ok") {
      setMessage("No se pudo guardar el socio.");
      return;
    }
    setName("");
    setTaxId("");
    setMessage("");
    onSaved();
  }
  return (
    <Drawer open={open} title="Nuevo socio" onClose={onClose}>
      <form className="grid gap-3" onSubmit={(event) => void submit(event)}>
        <label className="grid gap-1 text-sm">
          Nombre
          <Input required value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">
          Identificación fiscal
          <Input value={taxId} onChange={(event) => setTaxId(event.target.value)} />
        </label>
        {message === "" ? null : <p role="alert">{message}</p>}
        <Button type="submit">Guardar socio</Button>
      </form>
    </Drawer>
  );
}
