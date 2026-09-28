import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/socios")({
  component: SociosPage,
});

function SociosPage() {
  return (
    <ModulePlaceholder
      moduleName="Socios"
      description="Retiros de socios: resumen, historial de retiros y detalle por socio."
    />
  );
}
