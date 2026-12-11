/**
 * Financial Audit — Channel contracts.
 * EP-14-006, D-AUD-006.
 *
 * Records the interface/mechanism through which a command was initiated.
 *
 * Canonical channel categories from D-AUD-006:
 * - WEB: Web application interface
 * - WHATSAPP: WhatsApp conversational interface
 * - TELEGRAM: Telegram 1:1 conversational interface
 * - IMPORT: Import/batch upload (bank statements, bulk data)
 * - SYSTEM: System-initiated (scheduled jobs, automated processes)
 * - API: API/integration (future external integrations)
 *
 * Technical subtypes (admin tool, migration, specific job) belong in metadata.
 */

export const channelTypes = ["WEB", "WHATSAPP", "TELEGRAM", "IMPORT", "SYSTEM", "API"] as const;

export type ChannelType = (typeof channelTypes)[number];

export interface Channel {
  readonly type: ChannelType;
  readonly metadata?: ChannelMetadata;
}

export interface ChannelMetadata {
  readonly user_agent?: string;
  readonly ip_address?: string;
  readonly phone_number?: string;
  readonly wa_message_id?: string;
  readonly job_name?: string;
  readonly job_type?: string;
  readonly import_batch_id?: string;
  readonly import_source?: string;
  readonly migration_version?: string;
  readonly api_client_id?: string;
  readonly api_version?: string;
  readonly subtype?: string;
}

export function validateChannel(channel: unknown): channel is Channel {
  if (typeof channel !== "object" || channel === null) {
    return false;
  }

  const c = channel as Record<string, unknown>;

  if (typeof c["type"] !== "string" || !channelTypes.includes(c["type"] as ChannelType)) {
    return false;
  }

  if (c["metadata"] !== undefined) {
    if (typeof c["metadata"] !== "object" || c["metadata"] === null) {
      return false;
    }

    const metadata = c["metadata"] as Record<string, unknown>;
    if (metadata["user_agent"] !== undefined && typeof metadata["user_agent"] !== "string") {
      return false;
    }
    if (metadata["ip_address"] !== undefined && typeof metadata["ip_address"] !== "string") {
      return false;
    }
    if (metadata["phone_number"] !== undefined && typeof metadata["phone_number"] !== "string") {
      return false;
    }
    if (metadata["job_name"] !== undefined && typeof metadata["job_name"] !== "string") {
      return false;
    }
    if (
      metadata["migration_version"] !== undefined &&
      typeof metadata["migration_version"] !== "string"
    ) {
      return false;
    }
    if (metadata["api_client_id"] !== undefined && typeof metadata["api_client_id"] !== "string") {
      return false;
    }
  }

  return true;
}

export function validateActorChannelCombination(
  actorType: string,
  channelType: ChannelType,
): boolean {
  const invalidCombinations: Array<[string, ChannelType]> = [
    ["AI", "WEB"],
    ["AI", "WHATSAPP"],
    ["AI", "TELEGRAM"],
  ];

  return !invalidCombinations.some(([a, c]) => a === actorType && c === channelType);
}
