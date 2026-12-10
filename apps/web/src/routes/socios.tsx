import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "../components/ui/index.js";
import { useSearchParam } from "../navigation/search.js";
import { TreasuryPanel } from "../treasury/TreasuryPanel.js";

export const Route = createFileRoute("/socios")({
  component: SociosPage,
});

function SociosPage() {
  const nuevo = useSearchParam("nuevo");
  return (
    <div>
      <PageHeader
        title="Socios"
        description="Retiros de socios en pesos, con la cotización del dólar blue cuando existe."
      />
      <TreasuryPanel
        focus="withdrawal"
        layout="drawers"
        initialDrawer={nuevo === "retiro" ? "withdrawal" : null}
      />
    </div>
  );
}
