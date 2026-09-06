import { readFileSync } from "node:fs";

export const forbiddenWebRuntimePackages = [
  "next",
  "@clerk/nextjs",
  "@controlpyme/shared",
  "eslint-config-next",
] as const;

export type WebRuntimeFinding = {
  readonly file: string;
  readonly reason: string;
};

function dependencyKeys(manifest: unknown): string[] {
  if (typeof manifest !== "object" || manifest === null) {
    return [];
  }
  const record = manifest as Record<string, unknown>;
  const blocks = [record.dependencies, record.devDependencies, record.optionalDependencies];
  return blocks.flatMap((block) =>
    typeof block === "object" && block !== null ? Object.keys(block) : [],
  );
}

export function isForbiddenWebRuntimePackage(name: string): boolean {
  if (forbiddenWebRuntimePackages.includes(name as (typeof forbiddenWebRuntimePackages)[number])) {
    return true;
  }
  return name === "next" || name.startsWith("next/") || name.startsWith("@clerk/");
}

export function findingsFromWebPackageManifest(
  file: string,
  manifest: unknown,
): WebRuntimeFinding[] {
  return dependencyKeys(manifest)
    .filter((name) => isForbiddenWebRuntimePackage(name))
    .map((name) => ({
      file,
      reason: `web package dependency ${name} reintroduces a retired Next.js, Clerk, or legacy shared runtime`,
    }));
}

const forbiddenImportPattern =
  /(?:from|import)\s+["'](next(?:\/[^"']*)?|@clerk(?:\/[^"']*)?|@controlpyme\/shared(?:\/[^"']*)?)["']|require\(\s*["'](next(?:\/[^"']*)?|@clerk(?:\/[^"']*)?|@controlpyme\/shared(?:\/[^"']*)?)["']/;

export function findingsFromWebSource(file: string, contents: string): WebRuntimeFinding[] {
  if (!/\.(c|m)?[jt]sx?$/.test(file)) {
    return [];
  }
  const match = forbiddenImportPattern.exec(contents);
  if (match === null) {
    return [];
  }
  const specifier = match[1] ?? match[2] ?? "unknown";
  return [
    {
      file,
      reason: `web source imports retired runtime ${specifier}`,
    },
  ];
}

export function scanWebRuntimeFiles(
  files: ReadonlyArray<{ path: string; contents: string }>,
): WebRuntimeFinding[] {
  return files.flatMap((file) => {
    if (file.path.endsWith("package.json")) {
      return findingsFromWebPackageManifest(file.path, JSON.parse(file.contents) as unknown);
    }
    return findingsFromWebSource(file.path, file.contents);
  });
}

export function readUtf8(path: string): string {
  return readFileSync(path, "utf8");
}
