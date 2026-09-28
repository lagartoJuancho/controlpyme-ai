import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/gastos")({
  component: GastosPage,
});

function GastosPage() {
  return (
    <ModulePlaceholder
      moduleName="Gastos"
      description="Ciclo de egresos: gastos, cuentas por pagar, facturas recibidas, pagos, recurrentes y proveedores."
    />
  );
}
