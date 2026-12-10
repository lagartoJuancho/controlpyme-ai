import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/cheques")({
  beforeLoad: () => {
    throw redirect({ href: "/tesoreria?tab=cheques", replace: true });
  },
});
