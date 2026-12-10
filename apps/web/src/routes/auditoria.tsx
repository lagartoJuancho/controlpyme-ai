import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/auditoria")({
  component: AuditoriaPage,
});

function AuditoriaPage() {
  return (
    <ModulePlaceholder
      moduleName="Auditoría"
      description="Auditoría global de eventos materiales: consulta por fecha, usuario, acción y entidad."
    />
  );
}
