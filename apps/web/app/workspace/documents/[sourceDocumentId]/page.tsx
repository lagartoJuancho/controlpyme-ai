import { SourceDocumentDetailPageView } from "../../../../components/source-documents/review-detail-page";
import { ReviewCorrectionForm } from "../../../../components/source-documents/review-correction-form";
import { ReviewConfirmationButton } from "../../../../components/source-documents/review-confirmation-button";
import { ReviewRejectionButton } from "../../../../components/source-documents/review-rejection-button";
import { SoftDeleteDocumentButton } from "../../../../components/source-documents/soft-delete-document-button";
import { getApiBaseUrl } from "../../../../lib/source-documents/detail";
import { getSourceDocumentDetail } from "../../../../lib/source-documents/detail";

export default async function SourceDocumentDetailPage({
  params,
}: {
  params: Promise<{ sourceDocumentId: string }>;
}) {
  const { sourceDocumentId } = await params;
  const result = await getSourceDocumentDetail(sourceDocumentId);
  const apiBaseUrl = getApiBaseUrl();

  return (
    <SourceDocumentDetailPageView
      apiBaseUrl={apiBaseUrl}
      reviewCorrectionElement={
        result.status === "loaded" ? (
          <ReviewCorrectionForm apiBaseUrl={apiBaseUrl} detail={result.detail} />
        ) : null
      }
      reviewConfirmationElement={
        result.status === "loaded" ? (
          <ReviewConfirmationButton apiBaseUrl={apiBaseUrl} detail={result.detail} />
        ) : null
      }
      reviewRejectionElement={
        result.status === "loaded" ? (
          <ReviewRejectionButton apiBaseUrl={apiBaseUrl} detail={result.detail} />
        ) : null
      }
      result={result}
      softDeleteElement={
        result.status === "loaded" ? (
          <SoftDeleteDocumentButton apiBaseUrl={apiBaseUrl} sourceDocumentId={result.detail.id} />
        ) : null
      }
    />
  );
}
