import { createFileRoute } from "@tanstack/react-router";
import { ExpenseBoard } from "../expenses/ExpenseBoard.js";

export const Route = createFileRoute("/gastos")({
  component: GastosPage,
});

function GastosPage() {
  return <ExpenseBoard />;
}
