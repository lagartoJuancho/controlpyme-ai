import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/revision")({
  beforeLoad: () => {
    throw redirect({ href: "/comprobantes?tab=revisar", replace: true });
  },
});
