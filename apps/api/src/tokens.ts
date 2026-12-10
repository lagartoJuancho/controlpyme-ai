export const RUNTIME_CONFIG = Symbol("RUNTIME_CONFIG");
export const OBSERVABILITY_RUNTIME = Symbol("OBSERVABILITY_RUNTIME");

export type WorkspaceLookup = {
  findWorkspaceById(workspaceId: string): Promise<{ name: string } | null>;
};

export const WORKSPACE_LOOKUP = Symbol("WORKSPACE_LOOKUP");
export const PRE_TENANT = Symbol("PRE_TENANT");
