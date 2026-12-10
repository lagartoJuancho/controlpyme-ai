import { createFileRoute } from "@tanstack/react-router";
import { ExpenseBoard } from "../expenses/ExpenseBoard.js";
import { useSearchParam } from "../navigation/search.js";

export const Route = createFileRoute("/gastos")({
  component: GastosPage,
});

function GastosPage() {
  const tab = useSearchParam("tab");
  const nuevo = useSearchParam("nuevo");
  return <ExpenseBoard layout="drawers" initialTab={tab} initialDrawer={nuevo} />;
}
