import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/")({
  component: InicioPage,
});

function InicioPage() {
  return (
    <ModulePlaceholder
      moduleName="Inicio"
      description="Panel de situación general de la empresa. Esta superficie mostrará KPIs de caja, ventas, gastos, impuestos, comisiones y calidad operativa."
    />
  );
}
