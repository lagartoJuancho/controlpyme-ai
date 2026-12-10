import { createFileRoute } from "@tanstack/react-router";
import { CommissionsPanel } from "../commissions/CommissionsPanel.js";

export const Route = createFileRoute("/comisiones")({
  component: ComisionesPage,
});

function ComisionesPage() {
  return <CommissionsPanel mode="operations" />;
}
