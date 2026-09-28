import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/auditoria")({
  component: AuditoriaPage,
});

function AuditoriaPage() {
  return (
    <ModulePlaceholder
      moduleName="Auditoría"
      description="Auditoría global de eventos materiales: cambios financieros, de seguridad e integridad con procedencia completa."
    />
  );
}
