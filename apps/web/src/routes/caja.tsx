import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/caja")({
  component: CajaPage,
});

function CajaPage() {
  return (
    <ModulePlaceholder
      moduleName="Caja"
      description="Dinero real: cuentas financieras, movimientos, transferencias y conciliación. Responde: ¿qué dinero existe, dónde y por qué?"
    />
  );
}
