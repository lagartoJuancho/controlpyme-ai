import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/caja")({
  beforeLoad: () => {
    throw redirect({ to: "/tesoreria", replace: true });
  },
});
