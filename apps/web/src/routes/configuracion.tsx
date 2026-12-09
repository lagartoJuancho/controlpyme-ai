import { createFileRoute } from "@tanstack/react-router";
import { PartyLists } from "../catalog/PartyLists.js";

export const Route = createFileRoute("/configuracion")({
  component: ConfiguracionPage,
});

function ConfiguracionPage() {
  return <PartyLists />;
}
