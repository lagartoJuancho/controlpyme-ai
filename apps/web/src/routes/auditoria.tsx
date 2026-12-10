import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/auditoria")({
  beforeLoad: () => {
    throw redirect({ href: "/configuracion?seccion=auditoria", replace: true });
  },
});
