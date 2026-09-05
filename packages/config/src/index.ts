/**
 * Public entrypoint for @controlpyme/config.
 * Ownership: platform. Runtime validation and env contracts belong to #14.
 */
export const configPackage = {
  name: "@controlpyme/config",
  ownership: "platform",
  runtime: "deferred-to-issue-14",
} as const;
