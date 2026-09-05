import { contractsInternalSentinel } from "@controlpyme/contracts/src/internal/not-exported.ts";
import { contractsInternalSentinel as viaPath } from "../../../../packages/contracts/src/internal/not-exported.ts";

export const leak = { contractsInternalSentinel, viaPath };
