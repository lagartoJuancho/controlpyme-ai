import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "prompts");

/**
 * @param {'implement' | 'remediate' | 'review'} kind
 * @param {Record<string, string>} vars
 */
export function renderPrompt(kind, vars) {
  const template = readFileSync(join(root, `${kind}.md`), "utf8");
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? "");
}
