import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader, Tabs } from "../components/ui/index.js";
import { DocumentBoard } from "../documents/DocumentBoard.js";
import { ReviewQueue } from "../documents/ReviewQueue.js";
import { useSearchParam } from "../navigation/search.js";

export const Route = createFileRoute("/comprobantes")({
  component: ComprobantesPage,
});

function ComprobantesPage() {
  const requested = useSearchParam("tab");
  const nuevo = useSearchParam("nuevo");
  const initial = requested === "vinculados" || requested === "todos" ? requested : "revisar";
  const [tab, setTab] = useState(initial);
  return (
    <div>
      <PageHeader
        title="Comprobantes"
        description="Bandeja única para revisar, vincular y consultar comprobantes."
      />
      <Tabs
        label="Comprobantes"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "revisar", label: "Por revisar" },
          { id: "vinculados", label: "Vinculados" },
          { id: "todos", label: "Todos" },
        ]}
      />
      <div className="mt-4">
        {tab === "revisar" ? <ReviewQueue embedded split /> : null}
        {tab === "vinculados" ? (
          <DocumentBoard embedded linkStatus="linked" uploadStartsOpen={nuevo === "subir"} />
        ) : null}
        {tab === "todos" ? <DocumentBoard embedded uploadStartsOpen={nuevo === "subir"} /> : null}
        {tab === "revisar" && nuevo === "subir" ? (
          <DocumentBoard embedded uploadStartsOpen />
        ) : null}
      </div>
    </div>
  );
}
