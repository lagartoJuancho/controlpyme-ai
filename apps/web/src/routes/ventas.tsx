import { createFileRoute } from "@tanstack/react-router";
import { SalesBoard } from "../sales/SalesBoard.js";
import { useSearchParam } from "../navigation/search.js";

export const Route = createFileRoute("/ventas")({
  component: VentasPage,
});

function VentasPage() {
  const tab = useSearchParam("tab");
  const nuevo = useSearchParam("nuevo");
  return <SalesBoard layout="drawers" initialTab={tab} initialDrawer={nuevo} />;
}
