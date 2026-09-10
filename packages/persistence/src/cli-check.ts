import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { migrationsFolder, persistencePackage } from "./index.js";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")) as {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

const scripts = pkg.scripts ?? {};
if (Object.keys(scripts).some((name) => name === "push" || name.includes(":push"))) {
  throw new Error("D-ARCH-333: drizzle-kit push must not be a package script authority");
}
for (const [name, command] of Object.entries(scripts)) {
  if (/\bdrizzle-kit\s+push\b/.test(command)) {
    throw new Error(`D-ARCH-333: forbidden push authority in script ${name}`);
  }
}

const deps = { ...pkg.dependencies, ...pkg.devDependencies };
for (const forbidden of ["prisma", "@prisma/client", "typeorm", "sequelize", "mikro-orm"]) {
  if (deps[forbidden] !== undefined) {
    throw new Error(`D-ARCH-332: forbidden ORM dependency ${forbidden}`);
  }
}

if (persistencePackage.orm !== "drizzle-orm" || persistencePackage.driver !== "pg") {
  throw new Error("persistence package must declare drizzle-orm + pg");
}

const journal = JSON.parse(
  readFileSync(join(migrationsFolder(), "meta/_journal.json"), "utf8"),
) as { entries?: unknown[] };
if (!Array.isArray(journal.entries) || journal.entries.length < 1) {
  throw new Error("migrations journal must contain at least one reviewed entry");
}

console.log("persistence_check_ok");
