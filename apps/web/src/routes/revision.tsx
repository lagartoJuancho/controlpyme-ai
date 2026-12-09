import { createFileRoute } from "@tanstack/react-router";
import { ReviewQueue } from "../documents/ReviewQueue.js";

export const Route = createFileRoute("/revision")({
  component: RevisionPage,
});

function RevisionPage() {
  return <ReviewQueue />;
}
