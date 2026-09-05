import { adapter } from "../infrastructure/adapter.ts";

export function policy(): string {
  return adapter();
}
