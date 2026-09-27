import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/impuestos")({
  component: ImpuestosPage,
});

function ImpuestosPage() {
  return (
    <ModulePlaceholder
      moduleName="Impuestos"
      description="Gestión fiscal: estimaciones de IVA, obligaciones confirmadas y pagos fiscales."
    />
  );
}
