import { Outlet, createRootRoute } from "@tanstack/react-router";
import { Shell } from "../components/Shell.js";

export const Route = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  return (
    <Shell>
      <Outlet />
    </Shell>
  );
}
