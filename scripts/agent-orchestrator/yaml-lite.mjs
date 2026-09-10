/**
 * Minimal YAML subset loader for quality/agent-orchestration.yml.
 */

function stripComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === "#" && !inSingle && !inDouble) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line;
}

function parseScalar(raw) {
  const value = raw.trim();
  if (value === "") return "";
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "null" || value === "~") return null;
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  if (/^-?\d+$/.test(value)) return Number(value);
  if (value.startsWith("[") && value.endsWith("]")) {
    const inner = value.slice(1, -1).trim();
    if (inner === "") return [];
    return inner.split(",").map((part) => parseScalar(part.trim()));
  }
  return value;
}

/**
 * @param {string} source
 * @returns {Record<string, unknown>}
 */
export function parseOrchestrationYaml(source) {
  const lines = source.split(/\r?\n/).map((line) => stripComment(line));
  /** @type {Record<string, unknown>} */
  const root = {};
  /**
   * @type {{ indent: number, container: any, pendingKey: string | null, pendingIndent: number | null }[]}
   */
  const stack = [{ indent: -1, container: root, pendingKey: null, pendingIndent: null }];

  function flushPendingAsObject(frame, childIndent) {
    if (!frame.pendingKey) return frame;
    const obj = {};
    frame.container[frame.pendingKey] = obj;
    const child = {
      indent: frame.pendingIndent ?? childIndent,
      container: obj,
      pendingKey: null,
      pendingIndent: null,
    };
    frame.pendingKey = null;
    frame.pendingIndent = null;
    stack.push(child);
    return child;
  }

  for (const rawLine of lines) {
    if (rawLine.trim() === "") continue;
    const indent = rawLine.match(/^ */)?.[0].length ?? 0;
    const line = rawLine.trim();

    while (stack.length > 1) {
      const top = stack[stack.length - 1];
      if (Array.isArray(top.container)) {
        if (indent < top.indent) stack.pop();
        else break;
      } else if (indent <= top.indent) {
        stack.pop();
      } else {
        break;
      }
    }
    let frame = stack[stack.length - 1];

    if (line.startsWith("- ")) {
      const item = parseScalar(line.slice(2));
      if (frame.pendingKey) {
        const seq = [];
        frame.container[frame.pendingKey] = seq;
        frame.pendingKey = null;
        frame.pendingIndent = null;
        stack.push({ indent, container: seq, pendingKey: null, pendingIndent: null });
        stack[stack.length - 1].container.push(item);
      } else if (Array.isArray(frame.container)) {
        frame.container.push(item);
      } else {
        throw new Error(`YAML sequence item without array container: ${line}`);
      }
      continue;
    }

    const match = line.match(/^([^:]+):(.*)$/);
    if (!match) throw new Error(`Unsupported YAML line: ${line}`);
    const key = match[1].trim().replace(/^["']|["']$/g, "");
    const rest = match[2].trim();

    if (Array.isArray(frame.container)) {
      throw new Error(`YAML mapping entry inside sequence: ${line}`);
    }

    if (frame.pendingKey) {
      frame = flushPendingAsObject(frame, indent);
    }

    if (rest === "[]") {
      frame.container[key] = [];
    } else if (rest === "") {
      frame.pendingKey = key;
      frame.pendingIndent = indent;
    } else {
      frame.container[key] = parseScalar(rest);
    }
  }

  // Trailing pending key with no children → empty object
  const top = stack[stack.length - 1];
  if (top.pendingKey) {
    top.container[top.pendingKey] = {};
  }

  return root;
}
