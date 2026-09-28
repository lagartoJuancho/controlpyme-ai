import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/forecast")({
  component: ForecastPage,
});

function ForecastPage() {
  return (
    <ModulePlaceholder
      moduleName="Forecast"
      description="Proyección de caja: entradas esperadas, salidas esperadas y eventos sin fecha. Horizonte de 90 días."
    />
  );
}
