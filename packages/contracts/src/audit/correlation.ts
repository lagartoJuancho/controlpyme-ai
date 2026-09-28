/**
 * Financial Audit — Command/Correlation/Causation contracts.
 * EP-14-006, D-ARCH-078.
 *
 * command_id / correlation_id / causation_id are distinct concepts:
 * - command_id: The specific command execution that produced this event.
 * - correlation_id: Groups related commands across a user session/request.
 * - causation_id: The parent command/event that triggered this command.
 */

export interface CommandIdentity {
  readonly command_id: string;
  readonly correlation_id?: string;
  readonly causation_id?: string;
}

export function validateCommandIdentity(identity: unknown): identity is CommandIdentity {
  if (typeof identity !== "object" || identity === null) {
    return false;
  }

  const i = identity as Record<string, unknown>;

  if (typeof i["command_id"] !== "string" || i["command_id"].length === 0) {
    return false;
  }

  if (i["correlation_id"] !== undefined) {
    if (typeof i["correlation_id"] !== "string" || i["correlation_id"].length === 0) {
      return false;
    }
  }

  if (i["causation_id"] !== undefined) {
    if (typeof i["causation_id"] !== "string" || i["causation_id"].length === 0) {
      return false;
    }
  }

  return true;
}

export function isRootCommand(identity: CommandIdentity): boolean {
  return identity.causation_id === undefined;
}

export function isCausalChild(child: CommandIdentity, parent: CommandIdentity): boolean {
  return child.causation_id === parent.command_id;
}
