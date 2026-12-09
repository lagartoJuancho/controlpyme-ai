import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "../dashboard/Dashboard.js";

export const Route = createFileRoute("/")({
  component: InicioPage,
});

function InicioPage() {
  return <Dashboard />;
}
