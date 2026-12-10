import { useEffect, useState } from "react";
import { Badge, EmptyState, Notice, SectionHeader, Table, Td, Th } from "../components/ui/index.js";
import { loadTreasuryPartners } from "../treasury/load.js";
import { loadMessage } from "./messages.js";
import type { CatalogParty, LoadResult } from "./types.js";

/** Read only: the API has no way to create or edit partners yet. */
export function PartnerList({
  load = loadTreasuryPartners,
}: {
  load?: () => Promise<LoadResult<CatalogParty[]>>;
}) {
  const [partners, setPartners] = useState<LoadResult<CatalogParty[]> | undefined>();
  useEffect(() => {
    let active = true;
    void load().then((next) => {
      if (active) {
        setPartners(next);
      }
    });
    return () => {
      active = false;
    };
  }, [load]);

  return (
    <section aria-label="Socios">
      <SectionHeader title="Socios" />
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
      <p className="hint mt-2">El alta de socios todavía no está disponible desde la app.</p>
    </section>
  );
}
