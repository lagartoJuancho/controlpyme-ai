import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/comisiones")({
  component: ComisionesPage,
});

function ComisionesPage() {
  return (
    <ModulePlaceholder
      moduleName="Comisiones"
      description="Comisiones de vendedores: pendientes, pagadas, por vendedor y ajustes."
    />
  );
}
