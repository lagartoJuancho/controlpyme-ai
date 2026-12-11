import { Plus, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  FormFooter,
  Notice,
  SectionHeader,
  Table,
  Td,
  TextInput,
  Th,
} from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import { loadTreasuryPartners } from "../treasury/load.js";
import { createPartner, loadWriteSession, type WriteSession } from "./load.js";
import { loadMessage } from "./messages.js";
import type { CatalogParty, LoadResult } from "./types.js";

/** Partners of the company. Withdrawals are recorded in Socios. */
export function PartnerList({
  load = loadTreasuryPartners,
}: {
  load?: () => Promise<LoadResult<CatalogParty[]>>;
}) {
  const [partners, setPartners] = useState<LoadResult<CatalogParty[]> | undefined>();
  const [write, setWrite] = useState<WriteSession>({ status: "hidden" });
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const toast = useToast();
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
      <SectionHeader
        title="Socios"
        description="Personas que pueden retirar dinero de la empresa."
        {...(write.status === "ready"
          ? {
              actions: (
                <Button icon={Plus} onClick={() => setOpen(true)}>
                  Nuevo socio
                </Button>
              ),
            }
          : {})}
      />
      {partners === undefined ? (
        <Notice>Cargando socios…</Notice>
      ) : partners.status !== "ok" ? (
        <Notice>{loadMessage(partners)}</Notice>
      ) : partners.data.length === 0 ? (
        <EmptyState icon={Users} title="Todavía no hay socios." />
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
                <Td className="font-medium">{partner.displayName}</Td>
                <Td className="text-ink-2 tabular-nums">{partner.taxId ?? "Sin identificación"}</Td>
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
            toast("Socio guardado.");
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
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    const outcome = await createPartner(csrfToken, {
      partyId: crypto.randomUUID(),
      idempotencyKey: crypto.randomUUID(),
      displayName: name.trim(),
      ...(taxId.trim() === "" ? {} : { taxId: taxId.trim() }),
    });
    setPending(false);
    if (outcome !== "ok") {
      setMessage("No se pudo guardar el socio.");
      return;
    }
    setName("");
    setTaxId("");
    setMessage(undefined);
    onSaved();
  }
  return (
    <Drawer
      open={open}
      title="Nuevo socio"
      description="Después vas a poder registrar sus retiros en Socios."
      onClose={onClose}
    >
      <form className="form" onSubmit={(event) => void submit(event)}>
        <fieldset>
          <legend>Nuevo socio</legend>
          <TextInput
            label="Nombre"
            required
            value={name}
            placeholder="Nombre y apellido"
            onChange={(event) => setName(event.target.value)}
          />
          <TextInput
            label="Identificación fiscal"
            value={taxId}
            placeholder="CUIT o DNI (opcional)"
            onChange={(event) => setTaxId(event.target.value)}
          />
          <FormFooter message={message}>
            <Button type="submit" pending={pending}>
              Guardar socio
            </Button>
          </FormFooter>
        </fieldset>
      </form>
    </Drawer>
  );
}
