import { useRouterState } from "@tanstack/react-router";

export function useSearchParam(name: string): string | null {
  const search = useRouterState({ select: (state) => state.location.searchStr });
  return new URLSearchParams(search).get(name);
}
