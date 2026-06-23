import type {
  DocumentProcessingStatus,
  DocumentStorageStatus,
  EvidenceTypeHint,
} from "@controlpyme/shared";

import type { SourceChannel } from "../upload/history";

export type SourceDocumentEvidenceObject = {
  id: string;
  objectRole: string;
  contentType: string;
  contentLengthBytes: number;
  checksum: string;
  storedAt: string;
};

export type SourceDocumentEvidence = {
  status: DocumentStorageStatus;
  objects: SourceDocumentEvidenceObject[];
  access: {
    available: boolean;
    reason: string;
  };
};

export type SourceDocumentDetail = {
  id: string;
  sourceChannel: SourceChannel;
  originalFilename: string;
  contentType: string;
  fileSizeBytes: number;
  evidenceTypeHint: EvidenceTypeHint;
  processingStatus: DocumentProcessingStatus;
  storageStatus: DocumentStorageStatus;
  receivedAt: string;
  uploadedByUserId: string;
  evidence: SourceDocumentEvidence;
};

export type SourceDocumentDetailResult =
  | {
      detail: SourceDocumentDetail;
      status: "loaded";
    }
  | {
      detail: null;
      status: "not_configured" | "not_found" | "unavailable";
    };

export function getApiBaseUrl(): string | null {
  return process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? null;
}

export async function getSourceDocumentDetail(
  sourceDocumentId: string,
): Promise<SourceDocumentDetailResult> {
  const apiBaseUrl = getApiBaseUrl();
  if (!apiBaseUrl) {
    return {
      detail: null,
      status: "not_configured",
    };
  }

  try {
    const response = await fetch(`${apiBaseUrl}/source-documents/${sourceDocumentId}/detail`, {
      cache: "no-store",
    });

    if (response.status === 404) {
      return {
        detail: null,
        status: "not_found",
      };
    }

    if (!response.ok) {
      return {
        detail: null,
        status: "unavailable",
      };
    }

    return {
      detail: (await response.json()) as SourceDocumentDetail,
      status: "loaded",
    };
  } catch {
    return {
      detail: null,
      status: "unavailable",
    };
  }
}
