"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { ReviewQueue } from "../../src/components/reviews/ReviewQueue";
import { useHumanAuth } from "../../src/hooks/useHumanAuth";
import { peerReviewApi, type PendingPeerReview } from "../../src/lib/humanApi";
import { rememberReturnTo } from "../../src/lib/returnTo";

/**
 * Evidence from other people that is waiting for this person's review.
 *
 * This page used to call the API with no credentials. Every request was
 * refused, the failure was swallowed, and the page said "No pending reviews" —
 * so evidence sent to peer review could never be reviewed in the browser.
 */
export default function ReviewsPage() {
  const { isAuthenticated, loading: authLoading } = useHumanAuth();
  const [reviews, setReviews] = useState<PendingPeerReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await peerReviewApi.pending();
    if (res.ok && res.data) {
      setReviews(res.data.reviews);
      setError(null);
    } else {
      setError(res.error?.message ?? "Could not load the reviews waiting for you");
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) void load();
  }, [isAuthenticated, load]);

  const handleVote = useCallback(
    async (evidenceId: string, verdict: "approve" | "reject", confidence: number, reasoning: string) => {
      const res = await peerReviewApi.vote(evidenceId, { verdict, confidence, reasoning });
      if (!res.ok) {
        // Shown on the card that was being voted on.
        throw new Error(res.error?.message ?? "Your review could not be recorded");
      }
      setReviews((current) => (current ?? []).filter((review) => review.evidenceId !== evidenceId));
      setNotice(
        res.data?.rewardAmount
          ? `Review recorded. You earned ${res.data.rewardAmount} IT.`
          : "Review recorded. Thank you.",
      );
    },
    [],
  );

  if (authLoading) {
    return <main className="max-w-2xl mx-auto p-6 text-center text-charcoal-light">Loading...</main>;
  }

  if (!isAuthenticated) {
    return (
      <main className="max-w-2xl mx-auto p-6 text-center">
        <h1 className="text-2xl font-bold text-charcoal mb-3">Peer Reviews</h1>
        <p className="text-charcoal-light mb-4">Sign in to review evidence submitted by other people.</p>
        <Link
          href="/auth/human/login"
          onClick={() => rememberReturnTo("/reviews")}
          className="inline-block px-6 py-2 bg-terracotta text-cream rounded-lg hover:bg-terracotta-dark transition-colors"
        >
          Sign in
        </Link>
      </main>
    );
  }

  return (
    <main className="max-w-2xl mx-auto p-4">
      <h1 className="text-2xl font-bold text-charcoal mb-2">Peer Reviews</h1>
      <p className="text-sm text-charcoal-light mb-6">
        Look at what someone submitted for a mission and say whether it shows the mission was done. A few independent
        reviews decide the outcome, and the person who did the work is paid once it is verified.
      </p>

      {notice && (
        <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-900">
          {notice}
        </p>
      )}

      {error && (
        <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {error}{" "}
          <button type="button" onClick={() => void load()} className="underline">
            Try again
          </button>
        </div>
      )}

      {reviews === null && !error ? (
        <p className="text-center text-charcoal-light py-12">Loading reviews...</p>
      ) : (
        <ReviewQueue reviews={reviews ?? []} onVote={handleVote} />
      )}
    </main>
  );
}
