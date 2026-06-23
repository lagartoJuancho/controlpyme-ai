import type {
  DocumentProcessingStatus,
  DocumentStorageStatus,
  EvidenceTypeHint,
} from "@controlpyme/shared";

export type SourceChannel = "manual_upload" | "whatsapp";

export type ManualUploadHistoryItem = {
  id: string;
  source_channel: SourceChannel;
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  evidence_type_hint: EvidenceTypeHint;
  processing_status: DocumentProcessingStatus;
  storage_status: DocumentStorageStatus;
  received_at: string;
  uploaded_by_user_id: string;
};

export type ManualUploadHistoryResult = {
  items: ManualUploadHistoryItem[];
  status: "loaded" | "not_configured" | "unavailable";
};

type ManualUploadHistoryResponse = {
  items: ManualUploadHistoryItem[];
};

function getApiBaseUrl(): string | null {
  return process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? null;
}

export async function getManualUploadHistory(): Promise<ManualUploadHistoryResult> {
  const apiBaseUrl = getApiBaseUrl();
  if (!apiBaseUrl) {
    return {
      items: [],
      status: "not_configured",
    };
  }

  try {
    const response = await fetch(`${apiBaseUrl}/source-documents/manual-upload/history`, {
      cache: "no-store",
    });
    if (!response.ok) {
      return {
        items: [],
        status: "unavailable",
      };
    }

    const body = (await response.json()) as ManualUploadHistoryResponse;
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
