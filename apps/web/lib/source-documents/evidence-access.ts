import type { DocumentStorageStatus } from "@controlpyme/shared";

export type EvidenceAccessReference = {
  available: boolean;
  accessType: string;
  method: string;
  url: string;
  expiresAt: string;
  expiresInSeconds: number;
};

export function normalizeApiBaseUrl(apiBaseUrl: string | null | undefined): string | null {
  return apiBaseUrl?.replace(/\/$/, "") ?? null;
}

export function buildEvidenceAccessEndpoint(
  apiBaseUrl: string,
  sourceDocumentId: string,
  objectId: string,
): string {
  return `${normalizeApiBaseUrl(apiBaseUrl)}/source-documents/${sourceDocumentId}/evidence/${objectId}/access`;
}

export function canRequestEvidenceAccess(storageStatus: DocumentStorageStatus): boolean {
  return storageStatus === "stored";
}
