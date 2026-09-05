import { alphaPolicy } from "../domain/policy.ts";

export function adaptAlpha(): string {
  return alphaPolicy();
}
