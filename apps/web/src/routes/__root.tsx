import { Outlet, createRootRoute, useRouterState } from "@tanstack/react-router";
import { Shell } from "../components/Shell.js";

export const Route = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (pathname === "/auth/login") {
    return <Outlet />;
  }
  return (
    <Shell>
      <Outlet />
    </Shell>
  );
}
