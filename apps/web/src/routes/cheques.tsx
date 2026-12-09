import { createFileRoute } from "@tanstack/react-router";
import { ChecksPanel } from "../checks/ChecksPanel.js";

export const Route = createFileRoute("/cheques")({
  component: ChequesPage,
});

function ChequesPage() {
  return <ChecksPanel />;
}
