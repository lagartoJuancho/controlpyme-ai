/**
 * Public entrypoint for @controlpyme/contracts.
 * Ownership: platform. #13 establishes the package boundary only.
 * Product/financial Command DTOs and OpenAPI schemas are out of scope.
 */
export const contractsPackage = {
  name: "@controlpyme/contracts",
  ownership: "platform",
} as const;

export * from "./audit/index.js";
