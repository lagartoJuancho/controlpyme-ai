import { text, uuid } from "drizzle-orm/pg-core";
import { persistenceSchema } from "./harness.js";
import { tenantWorkspacePolicy } from "./rls.js";
import {
  tenantLeadingIndex,
  tenantOwnedForeignKey,
  tenantOwnedPrimaryKey,
} from "./tenant-owned.js";

/**
 * Technical fixtures proving tenant-safe relational keys (EP-14-003 / #37).
 * Not product entities — no Sales/Expenses/Auth semantics.
 */

export const tenancyParent = persistenceSchema
  .table(
    "tenancy_parent",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      label: text("label").notNull(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantLeadingIndex("tenancy_parent_workspace_idx", table.workspaceId),
      tenantWorkspacePolicy("tenancy_parent_workspace"),
    ],
  )
  .enableRLS();

export const tenancyChild = persistenceSchema
  .table(
    "tenancy_child",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      parentId: uuid("parent_id").notNull(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "tenancy_child_parent_workspace_fk",
        workspaceId: table.workspaceId,
        parentId: table.parentId,
        foreignWorkspaceId: tenancyParent.workspaceId,
        foreignId: tenancyParent.id,
      }),
      tenantLeadingIndex("tenancy_child_workspace_parent_idx", table.workspaceId, table.parentId),
      tenantWorkspacePolicy("tenancy_child_workspace"),
    ],
  )
  .enableRLS();
