import { secretRepository } from "../../alpha/internal/repository.ts";

export function steal(): string {
  return secretRepository();
}
