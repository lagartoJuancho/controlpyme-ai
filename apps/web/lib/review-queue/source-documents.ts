import type {
  DocumentProcessingStatus,
  DocumentStorageStatus,
  EvidenceTypeHint,
} from "@controlpyme/shared";

import type { SourceChannel } from "../upload/history";

export type ReviewQueueStatusFilter = "review_required" | "review_recommended";

export type ReviewQueueItem = {
  id: string;
  source_channel: SourceChannel;
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  evidence_type_hint: EvidenceTypeHint;
  processing_status: DocumentProcessingStatus;
  storage_status: DocumentStorageStatus;
  received_at: string;
};

export type ReviewQueueResult = {
  items: ReviewQueueItem[];
  status: "loaded" | "not_configured" | "unavailable";
};

type ReviewQueueResponse = {
  items: ReviewQueueItem[];
};

export function normalizeApiBaseUrl(apiBaseUrl: string | null | undefined): string | null {
  return apiBaseUrl?.replace(/\/$/, "") ?? null;
}

export function buildReviewQueueEndpoint({
  apiBaseUrl,
  limit,
  status,
}: {
  apiBaseUrl: string;
  limit?: number;
  status?: ReviewQueueStatusFilter;
}): string {
  const normalizedApiBaseUrl = normalizeApiBaseUrl(apiBaseUrl);
  if (!normalizedApiBaseUrl) {
    throw new Error("api_base_url_required");
  }
  const endpoint = new URL(`${normalizedApiBaseUrl}/source-documents/review-queue`);

  if (status) {
    endpoint.searchParams.set("status", status);
  }
  if (limit !== undefined) {
    endpoint.searchParams.set("limit", String(limit));
  }

  return endpoint.toString();
}

export function getApiBaseUrl(): string | null {
  return normalizeApiBaseUrl(process.env.NEXT_PUBLIC_API_BASE_URL);
}

export async function getReviewQueue({
  fetchQueue = fetch,
  limit,
  status,
}: {
  fetchQueue?: typeof fetch;
  limit?: number;
  status?: ReviewQueueStatusFilter;
} = {}): Promise<ReviewQueueResult> {
  const apiBaseUrl = getApiBaseUrl();
  if (!apiBaseUrl) {
    return {
      items: [],
      status: "not_configured",
    };
  }

  try {
    const response = await fetchQueue(buildReviewQueueEndpoint({ apiBaseUrl, limit, status }), {
      cache: "no-store",
    });
    if (!response.ok) {
      return {
        items: [],
        status: "unavailable",
      };
    }

    const body = (await response.json()) as ReviewQueueResponse;
    return {
      items: body.items,
      status: "loaded",
    };
  } catch {
    return {
      items: [],
      status: "unavailable",
    };
  }
}
