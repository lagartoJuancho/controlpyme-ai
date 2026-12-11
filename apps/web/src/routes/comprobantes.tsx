import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useRole } from "../components/role.js";
import { PageHeader, Tabs } from "../components/ui/index.js";
import { DocumentBoard } from "../documents/DocumentBoard.js";
import { ReviewQueue } from "../documents/ReviewQueue.js";
import { useSearchParam } from "../navigation/search.js";

export const Route = createFileRoute("/comprobantes")({
  component: ComprobantesPage,
});

function ComprobantesPage() {
  const role = useRole();
  const requested = useSearchParam("tab");
  const nuevo = useSearchParam("nuevo");
  const [chosen, setTab] = useState(
    requested === "vinculados" || requested === "todos" ? requested : "revisar",
  );
  const [uploads, setUploads] = useState(0);
  if (role === undefined) {
    return <p className="text-body-sm text-ink-3">Cargando…</p>;
  }
  // The review queue belongs to the office; a seller only sees what they uploaded.
  const reviews = role !== "SELLER" && role !== "OWNER";
  const tab = !reviews && chosen === "revisar" ? "todos" : chosen;
  return (
    <div>
      <PageHeader
        title="Comprobantes"
        description={
          reviews
            ? "Bandeja única para revisar, vincular y consultar comprobantes."
            : "Subí y consultá comprobantes."
        }
      />
      <Tabs
        label="Comprobantes"
        value={tab}
        onChange={setTab}
        tabs={[
          ...(reviews ? [{ id: "revisar", label: "Por revisar" }] : []),
          { id: "vinculados", label: "Vinculados" },
          { id: "todos", label: "Todos" },
        ]}
      />
      <div className="mt-5 grid gap-5">
        {tab === "revisar" ? (
          <>
            <DocumentBoard
              embedded
              hideList
              uploadStartsOpen={nuevo === "subir"}
              onUploaded={() => setUploads((count) => count + 1)}
            />
            <ReviewQueue key={uploads} embedded split />
          </>
        ) : null}
        {tab === "vinculados" ? (
          <DocumentBoard embedded linkStatus="linked" uploadStartsOpen={nuevo === "subir"} />
        ) : null}
        {tab === "todos" ? <DocumentBoard embedded uploadStartsOpen={nuevo === "subir"} /> : null}
      </div>
    </div>
  );
}
