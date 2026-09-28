import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/ventas")({
  component: VentasPage,
});

function VentasPage() {
  return (
    <ModulePlaceholder
      moduleName="Ventas"
      description="Ciclo de ingresos completo: ventas, cuentas por cobrar, facturas emitidas, cobros y clientes."
    />
  );
}
