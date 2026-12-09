import { PERSISTENCE_LABELS } from "./constants.mjs";

const PATH_PATTERNS = [
  /(^|\/)packages\/persistence\//,
  /(^|\/)migrations\//,
  /\.sql$/i,
  /(^|\/)packages\/shared-kernel\/src\/money(\.|\/)/,
  /(^|\/)packages\/shared-kernel\/src\/rate(\.|\/)/,
];

export function persistenceFromSignals({ labels = [], changedPaths = [] } = {}) {
  const labelHit = labels.some((label) => PERSISTENCE_LABELS.includes(label));
  const pathHit = changedPaths.some((filePath) =>
    PATH_PATTERNS.some((pattern) => pattern.test(filePath)),
  );
  return labelHit || pathHit;
}

export function resolvePersistenceMode({ explicit = false, labels = [], changedPaths = [] } = {}) {
  if (explicit || persistenceFromSignals({ labels, changedPaths })) return "persistence";
  return "base";
}
