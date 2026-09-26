import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "../components/ModulePlaceholder.js";

export const Route = createFileRoute("/configuracion")({
  component: ConfiguracionPage,
});

function ConfiguracionPage() {
  return (
    <ModulePlaceholder
      moduleName="Configuración"
      description="Administración: empresa, fiscal/IVA, usuarios y acceso, vendedores, cuentas financieras, categorías y gastos recurrentes."
    />
  );
}
