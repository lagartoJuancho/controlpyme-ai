import { spawnSync } from "node:child_process";

const project = "controlpyme-issue14";

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...options,
  });
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} failed (${result.status})\n${result.stdout}\n${result.stderr}`,
    );
  }
  return result;
}

try {
  run("docker", ["compose", "-p", project, "up", "-d", "--wait", "postgres"]);
  const version = run("docker", [
    "compose",
    "-p",
    project,
    "exec",
    "-T",
    "postgres",
    "psql",
    "-U",
    "controlpyme",
    "-d",
    "controlpyme",
    "-tAc",
    "SHOW server_version;",
  ]);
  const raw = version.stdout.trim();
  console.log(`PostgreSQL server_version=${raw}`);
  if (!raw.startsWith("18.")) {
    throw new Error(`Expected PostgreSQL 18.x, received ${raw}`);
  }
} finally {
  spawnSync("docker", ["compose", "-p", project, "down", "-v"], {
    encoding: "utf8",
    stdio: "inherit",
  });
}
