import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/documentos")({
  component: DocumentosPage,
});

function DocumentosPage() {
  return (
    <ModulePlaceholder
      moduleName="Documentos"
      description="Archivo documental transversal: todos los documentos, sin vincular y con incidencias."
    />
  );
}
