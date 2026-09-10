import {
  type AnyPgColumn,
  foreignKey,
  index,
  primaryKey,
  type ExtraConfigColumn,
} from "drizzle-orm/pg-core";

/**
 * Reusable tenant-safe key helpers for Drizzle table definitions (D-ARCH-038/039).
 * Callers supply columns; helpers only encode composite PK/FK + tenant-leading indexes.
 */

export function tenantOwnedPrimaryKey(workspaceId: ExtraConfigColumn, id: ExtraConfigColumn) {
  return primaryKey({ columns: [workspaceId, id] });
}

export function tenantOwnedForeignKey(options: {
  name: string;
  workspaceId: ExtraConfigColumn;
  parentId: ExtraConfigColumn;
  foreignWorkspaceId: AnyPgColumn;
  foreignId: AnyPgColumn;
}) {
  return foreignKey({
    name: options.name,
    columns: [options.workspaceId, options.parentId],
    foreignColumns: [options.foreignWorkspaceId, options.foreignId],
  });
}

export function tenantLeadingIndex(
  name: string,
  workspaceId: ExtraConfigColumn,
  ...rest: ExtraConfigColumn[]
) {
  return index(name).on(workspaceId, ...rest);
}
