import type { LoadResult } from "./types.js";

export function loadMessage(result: Exclude<LoadResult<unknown>, { status: "ok" }>): string {
  if (result.status === "unauthorized") {
    return "Tenés que iniciar sesión.";
  }
  if (result.status === "forbidden") {
    return "No tenés permiso para ver este dato.";
  }
  return "No pudimos cargar los datos.";
}
