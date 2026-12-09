/**
 * D-ARCH-400 / D-PLAN-054: single architecture-dependency gate.
 * dependency-cruiser is named by BASE-13. Do not add a second boundaries ESLint plugin.
 *
 * @type {import("dependency-cruiser").IConfiguration}
 */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      comment: "Canonical packages and backend modules must not form import cycles.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "no-package-deep-imports",
      comment:
        "Consumers must import @controlpyme/* through the public exports map, not src/internal paths.",
      severity: "error",
      from: { pathNot: "^packages/contracts/" },
      to: {
        path: "(^packages/contracts/src/internal/|@controlpyme/contracts/src/)",
      },
    },
    {
      name: "no-canonical-legacy-shared",
      comment:
        "Legacy @controlpyme/shared is retired. Canonical packages, backend, and the web SPA must not depend on it.",
      severity: "error",
      from: {
        path: "^(packages/(contracts|shared-kernel|config|observability|persistence)|apps/(scheduler|api|worker|web)|backend|tests/architecture/fixtures)/",
      },
      to: {
        path: "(^packages/shared/|node_modules/@controlpyme/shared|^@controlpyme/shared)",
      },
    },
    {
      name: "no-web-next-or-clerk",
      comment:
        "Canonical web is a React + Vite SPA. Next.js and Clerk must not return as runtime authority.",
      severity: "error",
      from: {
        path: "(?:^apps/web/|tests/architecture/fixtures/[^/]+/apps/web/)",
      },
      to: {
        path: "(^|/)(node_modules/)?(next|@clerk)(/|$)",
      },
    },
    {
      name: "no-web-package-src-imports",
      comment:
        "Canonical web must import @controlpyme/* through public exports, not package src trees.",
      severity: "error",
      from: {
        path: "(?:^apps/web/|tests/architecture/fixtures/[^/]+/apps/web/)",
      },
      to: {
        path: "(^packages/[^/]+/src/|@controlpyme/[^/]+/src/)",
      },
    },
    {
      name: "no-web-backend-internals",
      comment: "Canonical web must not import backend module internals or repositories.",
      severity: "error",
      from: {
        path: "(?:^apps/web/|tests/architecture/fixtures/[^/]+/apps/web/)",
      },
      to: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/(internal|infrastructure/repositories)(/|$)",
      },
    },
    {
      name: "no-cross-module-internals",
      comment: "D-ARCH-400: a module may not import another module's internals or repositories.",
      severity: "error",
      from: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)([^/]+)/",
      },
      to: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)([^/]+)/(internal|infrastructure/repositories)(/|$)",
        pathNot: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)$1/",
      },
    },
    {
      name: "no-domain-to-application",
      comment: "D-ARCH-004: Domain must not import Application.",
      severity: "error",
      from: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/domain/",
      },
      to: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/application/",
      },
    },
    {
      name: "no-domain-to-infrastructure",
      comment: "D-ARCH-004: Domain must not import Infrastructure.",
      severity: "error",
      from: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/domain/",
      },
      to: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/infrastructure/",
      },
    },
    {
      name: "no-domain-to-interfaces",
      comment: "D-ARCH-004: Domain must not import Interfaces.",
      severity: "error",
      from: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/domain/",
      },
      to: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/interfaces/",
      },
    },
    {
      name: "no-domain-to-framework",
      comment:
        "D-ARCH-004: Domain must not know HTTP/NestJS/Fastify/React or other application frameworks.",
      severity: "error",
      from: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/domain/",
      },
      to: {
        path: "(^|/)(node_modules/)?(@nestjs|fastify|react|react-dom|next|express)(/|$)",
      },
    },
    {
      name: "no-domain-to-observability",
      comment:
        "D-ARCH-004 / D-ARCH-359: Domain must not import technical observability. Telemetry is not Financial Audit.",
      severity: "error",
      from: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/domain/",
      },
      to: {
        path: "(^packages/observability/|node_modules/@controlpyme/observability|^@controlpyme/observability)",
      },
    },
    {
      name: "no-domain-to-config",
      comment:
        "D-ARCH-004: Domain must not import runtime config adapters. Config parsing belongs to Interfaces/entrypoint.",
      severity: "error",
      from: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/domain/",
      },
      to: {
        path: "(^packages/config/|node_modules/@controlpyme/config|^@controlpyme/config)",
      },
    },
    {
      name: "no-shared-kernel-to-persistence",
      comment:
        "Shared Kernel must not depend on persistence/ORM. Persistence is a platform adapter.",
      severity: "error",
      from: {
        path: "^packages/shared-kernel/",
      },
      to: {
        path: "(^packages/persistence/|node_modules/@controlpyme/persistence|^@controlpyme/persistence|(^|/)(node_modules/)?(drizzle-orm|pg)(/|$))",
      },
    },
    {
      name: "no-domain-to-persistence",
      comment:
        "D-ARCH-004: Domain must not import the persistence adapter package. Use application/infrastructure ports instead.",
      severity: "error",
      from: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/domain/",
      },
      to: {
        path: "(^packages/persistence/|node_modules/@controlpyme/persistence|^@controlpyme/persistence)",
      },
    },
    {
      name: "no-domain-to-external-provider",
      comment:
        "D-ARCH-004: Domain must not import AWS, DB/ORM, queues, storage, or external providers.",
      severity: "error",
      from: {
        path: "(?:^backend/|tests/architecture/fixtures/[^/]+/backend/)[^/]+/domain/",
      },
      to: {
        path: "(^|/)(node_modules/)?(@aws-sdk|aws-sdk|drizzle-orm|pg|postgres|ioredis|bullmq|openai|@anthropic-ai|whatsapp)(/|$)",
      },
    },
    {
      name: "no-direct-tenant-db-access",
      comment:
        "INV-SEC-032: Ordinary tenant-scoped DB access must use TenantDbContext. Direct pool/client access is restricted to persistence package internals, migrations, and integration tests. The system-scoped pre-tenant primitive lives in packages/persistence/src/pre-tenant-access.ts; do not widen this allowlist to packages/access.",
      severity: "error",
      from: {
        pathNot:
          "^(packages/persistence/(src|migrations|scripts)|apps/(api|worker|scheduler)/src/migrations|.*\\.integration\\.test\\.ts)(/|$)",
      },
      to: {
        path: "(^|/)(node_modules/)?(pg|drizzle-orm)(/|$)",
      },
    },
  ],
  options: {
    doNotFollow: {
      path: "(^|/)node_modules/",
    },
    exclude: {
      path: "(^|/)(dist|\\.turbo|coverage)/",
    },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default"],
      extensions: [".ts", ".tsx", ".js", ".mjs", ".cjs"],
    },
    reporterOptions: {
      text: {
        highlightFocused: true,
      },
    },
  },
};
