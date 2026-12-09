import { createFileRoute } from "@tanstack/react-router";
import { CashPosition } from "../catalog/CashPosition.js";

export const Route = createFileRoute("/caja")({
  component: CajaPage,
});

function CajaPage() {
  return <CashPosition />;
}
