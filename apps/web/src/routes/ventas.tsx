import { createFileRoute } from "@tanstack/react-router";
import { SalesBoard } from "../sales/SalesBoard.js";

export const Route = createFileRoute("/ventas")({
  component: VentasPage,
});

function VentasPage() {
  return <SalesBoard />;
}
