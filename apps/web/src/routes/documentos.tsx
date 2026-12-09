import { createFileRoute } from "@tanstack/react-router";
import { DocumentBoard } from "../documents/DocumentBoard.js";

export const Route = createFileRoute("/documentos")({
  component: DocumentosPage,
});

function DocumentosPage() {
  return <DocumentBoard />;
}
