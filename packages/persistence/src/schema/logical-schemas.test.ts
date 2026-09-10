import { describe, expect, it } from "vitest";
import {
  isLogicalSchemaName,
  isPlatformSchemaName,
  LOGICAL_SCHEMAS,
  PLATFORM_SCHEMAS,
  TENANT_OWNED_OWNERSHIP,
} from "./logical-schemas.js";

describe("logical schema and ownership conventions", () => {
  it("exposes the D-ARCH-414 logical schema map", () => {
    expect(LOGICAL_SCHEMAS).toContain("sales");
    expect(LOGICAL_SCHEMAS).toContain("system");
    expect(LOGICAL_SCHEMAS).toContain("access");
    expect(isLogicalSchemaName("sales")).toBe(true);
    expect(isLogicalSchemaName("persistence")).toBe(false);
    expect(PLATFORM_SCHEMAS).toEqual(["persistence"]);
    expect(isPlatformSchemaName("persistence")).toBe(true);
  });

  it("documents tenant-owned key conventions without claiming RLS/TenantDbContext", () => {
    expect(TENANT_OWNED_OWNERSHIP.workspaceColumn).toBe("workspace_id");
    expect(TENANT_OWNED_OWNERSHIP.primaryKey).toEqual(["workspace_id", "id"]);
    expect(TENANT_OWNED_OWNERSHIP.idIsNotAuthorization).toBe(true);
    expect(TENANT_OWNED_OWNERSHIP.rls).toBe("deferred-to-EP-14-004");
    expect(TENANT_OWNED_OWNERSHIP.tenantDbContext).toBe("deferred-to-EP-14-004");
  });
});
