import { ReviewQueueList } from "../../../components/review-queue/review-queue-list";
import {
  getReviewQueue,
  type ReviewQueueStatusFilter,
} from "../../../lib/review-queue/source-documents";

function parseReviewQueueStatusFilter(
  value: string | string[] | undefined,
): ReviewQueueStatusFilter | undefined {
  const status = Array.isArray(value) ? value[0] : value;
  if (status === "review_required" || status === "review_recommended") {
    return status;
  }

  return undefined;
}

export default async function ReviewQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const { status } = await searchParams;
  const activeStatus = parseReviewQueueStatusFilter(status);
  const queue = await getReviewQueue({ status: activeStatus });

  return <ReviewQueueList activeStatus={activeStatus} queue={queue} />;
}
