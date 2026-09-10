/**
 * Public entrypoint for @controlpyme/shared-kernel.
 * Ownership: platform. Shared Kernel stays minimum (D-ARCH-005).
 * Money, WorkspaceContext, IVA, Commission, Allocation, Cash, Forecast,
 * documents, review policy, AI extraction and business Audit are not implemented here.
 */
export const sharedKernelPackage = {
  name: "@controlpyme/shared-kernel",
  ownership: "platform",
  policy: "minimum",
} as const;

export { assertUuidV7, isUuidV7, newMaterialId } from "./ids.js";
