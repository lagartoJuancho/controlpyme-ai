import { normalizeApiBaseUrl } from "./evidence-access";

export type SourceDocumentSoftDeleteResult = {
  id: string;
  deletedAt: string;
  deletedByUserId: string;
  deletionReason: string | null;
  auditEventName: "source_document_soft_deleted";
};

export function buildSourceDocumentSoftDeleteEndpoint(
  apiBaseUrl: string,
  sourceDocumentId: string,
): string {
  return `${normalizeApiBaseUrl(apiBaseUrl)}/source-documents/${sourceDocumentId}`;
}
