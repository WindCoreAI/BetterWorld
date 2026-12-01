"use client";

import { ReviewCard } from "./ReviewCard";

interface PendingReview {
  evidenceId: string;
  missionTitle: string;
  missionDescription: string;
  evidenceType: string;
  contentUrl: string | null;
  thumbnailUrl: string | null;
  gpsDistanceMeters: number | null;
}

interface ReviewQueueProps {
  reviews: PendingReview[];
  onVote: (evidenceId: string, verdict: "approve" | "reject", confidence: number, reasoning: string) => Promise<void>;
}

export function ReviewQueue({ reviews, onVote }: ReviewQueueProps) {
  if (reviews.length === 0) {
    return (
      <div className="text-center py-12 text-charcoal-light">
        <p className="text-lg">Nothing is waiting for your review</p>
        <p className="text-sm mt-1">New evidence appears here when other people submit it.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-charcoal-light">
        {reviews.length} {reviews.length === 1 ? "submission is" : "submissions are"} waiting for your review.
      </p>
      {reviews.map((review) => (
        <ReviewCard
          key={review.evidenceId}
          evidenceId={review.evidenceId}
          missionTitle={review.missionTitle}
          missionDescription={review.missionDescription}
          evidenceType={review.evidenceType}
          contentUrl={review.contentUrl}
          thumbnailUrl={review.thumbnailUrl}
          gpsDistanceMeters={review.gpsDistanceMeters}
          onVote={onVote}
        />
      ))}
    </div>
  );
}
