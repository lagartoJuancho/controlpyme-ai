import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/revision")({
  component: RevisionPage,
});

function RevisionPage() {
  return (
    <ModulePlaceholder
      moduleName="Revisión"
      description="Cola de trabajo transversal. Aquí se gestionarán diferencias de cuenta, movimientos sin clasificar, propuestas de IA pendientes, documentos sin vincular y otros items que requieren intervención humana."
    />
  );
}
