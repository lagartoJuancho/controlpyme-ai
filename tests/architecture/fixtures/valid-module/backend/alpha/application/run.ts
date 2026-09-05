import { alphaPolicy } from "../domain/policy.ts";

export function runAlpha(): string {
  return alphaPolicy();
}
