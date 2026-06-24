import type { EvidenceType } from "./types";

export type ManualEvidenceUploadDocument = {
  id: string;
  company_id: string;
  uploaded_by_user_id: string;
  source_channel: "manual_upload" | "whatsapp";
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  evidence_type_hint: EvidenceType["id"];
  processing_status: string;
  storage_status: string;
  received_at: string;
};

export type ManualEvidenceUploadResult =
  | {
      status: "success";
      sourceDocument: ManualEvidenceUploadDocument;
    }
  | {
      status: "not_configured" | "request_failed" | "network_error";
      responseStatus?: number;
    };

export function normalizeApiBaseUrl(apiBaseUrl: string | null | undefined): string | null {
  return apiBaseUrl?.replace(/\/$/, "") ?? null;
}

export function buildManualUploadEvidenceEndpoint(apiBaseUrl: string): string {
  return `${normalizeApiBaseUrl(apiBaseUrl)}/source-documents/manual-upload/evidence`;
}

export function buildManualUploadEvidenceFormData(
  file: File,
  evidenceTypeHint: EvidenceType["id"],
): FormData {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("original_filename", file.name);
  formData.append("content_type", file.type);
  formData.append("file_size_bytes", String(file.size));
  formData.append("evidence_type_hint", evidenceTypeHint);
  return formData;
}

export async function uploadManualEvidence({
  apiBaseUrl,
  evidenceTypeHint,
  fetchUpload = fetch,
  file,
}: {
  apiBaseUrl: string | null;
  evidenceTypeHint: EvidenceType["id"];
  fetchUpload?: typeof fetch;
  file: File;
}): Promise<ManualEvidenceUploadResult> {
  const normalizedApiBaseUrl = normalizeApiBaseUrl(apiBaseUrl);
  if (!normalizedApiBaseUrl) {
    return { status: "not_configured" };
  }

  try {
    const response = await fetchUpload(buildManualUploadEvidenceEndpoint(normalizedApiBaseUrl), {
      body: buildManualUploadEvidenceFormData(file, evidenceTypeHint),
      method: "POST",
    });

    if (!response.ok) {
      return {
        responseStatus: response.status,
        status: "request_failed",
      };
    }

    const sourceDocument = (await response.json()) as ManualEvidenceUploadDocument;
    return {
      sourceDocument,
      status: "success",
    };
  } catch {
    return { status: "network_error" };
  }
}
