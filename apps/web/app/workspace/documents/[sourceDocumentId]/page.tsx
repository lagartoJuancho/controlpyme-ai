import Link from "next/link";

import { EvidenceMetadataSection } from "../../../../components/source-documents/evidence-metadata-section";
import { SoftDeleteDocumentButton } from "../../../../components/source-documents/soft-delete-document-button";
import { getApiBaseUrl } from "../../../../lib/source-documents/detail";
import { getSourceDocumentDetail } from "../../../../lib/source-documents/detail";

function detailStatusMessage(status: "not_configured" | "not_found" | "unavailable"): string {
  if (status === "not_configured") {
    return "Document detail API is not configured yet. Set NEXT_PUBLIC_API_BASE_URL to load evidence metadata.";
  }

  if (status === "not_found") {
    return "Document detail was not found for the active company.";
  }

  return "Document detail is temporarily unavailable.";
}

export default async function SourceDocumentDetailPage({
  params,
}: {
  params: Promise<{ sourceDocumentId: string }>;
}) {
  const { sourceDocumentId } = await params;
  const result = await getSourceDocumentDetail(sourceDocumentId);
  const apiBaseUrl = getApiBaseUrl();

  return (
    <div style={{ display: "grid", gap: "24px" }}>
      <div>
        <Link href="/workspace/upload">Back to manual upload</Link>
        <p style={{ color: "#475569", margin: "16px 0 0" }}>Document detail</p>
        <h1 style={{ fontSize: "2rem", margin: "8px 0 0" }}>Evidence metadata review</h1>
      </div>

      {result.status === "loaded" ? (
        <>
          <EvidenceMetadataSection detail={result.detail} />
          <SoftDeleteDocumentButton apiBaseUrl={apiBaseUrl} sourceDocumentId={result.detail.id} />
        </>
      ) : (
        <p
          style={{
            background: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: "12px",
            color: "#92400e",
            margin: 0,
            maxWidth: "920px",
            padding: "16px",
          }}
        >
          {detailStatusMessage(result.status)}
        </p>
      )}
    </div>
  );
}
