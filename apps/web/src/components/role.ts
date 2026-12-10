import { createContext, useContext } from "react";
import type { AppRole } from "../navigation/model.js";

/** undefined while the session is loading; null when there is no session. */
export const RoleContext = createContext<AppRole | null | undefined>(null);

export function useRole(): AppRole | null | undefined {
  return useContext(RoleContext);
}
