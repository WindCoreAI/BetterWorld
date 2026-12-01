"use client";

import { useState } from "react";

interface ReviewCardProps {
  evidenceId: string;
  missionTitle: string;
  missionDescription: string;
  evidenceType: string;
  contentUrl: string | null;
  thumbnailUrl: string | null;
  gpsDistanceMeters: number | null;
  onVote: (evidenceId: string, verdict: "approve" | "reject", confidence: number, reasoning: string) => Promise<void>;
}

const MIN_REASONING = 20;

function formatDistance(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${meters} m`;
}

/** One piece of evidence to review: what was asked, what was submitted, and the reviewer's verdict. */
export function ReviewCard({
  evidenceId,
  missionTitle,
  missionDescription,
  evidenceType,
  contentUrl,
  thumbnailUrl,
  gpsDistanceMeters,
  onVote,
}: ReviewCardProps) {
  const [verdict, setVerdict] = useState<"approve" | "reject" | null>(null);
  const [confidence, setConfidence] = useState(0.8);
  const [reasoning, setReasoning] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reasoningId = `review-reasoning-${evidenceId}`;
  const confidenceId = `review-confidence-${evidenceId}`;
  const ready = verdict !== null && reasoning.trim().length >= MIN_REASONING;
  // Prefer the small rendition in the card; the link opens the full file.
  const preview = thumbnailUrl ?? (evidenceType === "photo" ? contentUrl : null);

  const handleSubmit = async () => {
    if (!verdict || reasoning.trim().length < MIN_REASONING) {
      setError(`Choose approve or reject and give a reason (at least ${MIN_REASONING} characters).`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onVote(evidenceId, verdict, confidence, reasoning.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your review could not be recorded");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <article className="border border-charcoal/15 bg-white rounded-lg p-4 space-y-4">
      <header>
        <p className="text-xs uppercase tracking-wide text-charcoal-light">The mission asked for</p>
        <h3 className="font-medium text-charcoal">{missionTitle}</h3>
        <p className="text-sm text-charcoal-light mt-1">{missionDescription}</p>
      </header>

      <div>
        <p className="text-xs uppercase tracking-wide text-charcoal-light mb-1">What was submitted</p>
        {preview ? (
          <a href={contentUrl ?? preview} target="_blank" rel="noreferrer" className="block">
            {/* Plain <img>: the source is a short-lived signed URL, not a static asset */}
            <img
              src={preview}
              alt={`Evidence submitted for ${missionTitle}`}
              className="max-h-96 w-full rounded bg-charcoal/5 object-contain"
            />
            <span className="mt-1 block text-xs text-terracotta">Open full size</span>
          </a>
        ) : contentUrl ? (
          <a href={contentUrl} target="_blank" rel="noreferrer" className="text-sm text-terracotta hover:underline">
            Open the submitted {evidenceType}
          </a>
        ) : (
          <p className="text-sm text-red-700">The submitted file could not be loaded. Do not review it blind.</p>
        )}
      </div>

      <p className="text-sm text-charcoal-light">
        {gpsDistanceMeters !== null
          ? `Taken about ${formatDistance(gpsDistanceMeters)} from the mission location.`
          : "No location was recorded with this submission."}
      </p>

      <div className="space-y-3">
        <div className="flex gap-2" role="group" aria-label="Your verdict">
          <button
            type="button"
            onClick={() => setVerdict("approve")}
            aria-pressed={verdict === "approve"}
            className={`flex-1 py-2 rounded text-sm font-medium ${verdict === "approve" ? "bg-green-700 text-white" : "bg-green-50 text-green-800 border border-green-200"}`}
          >
            It shows the mission was done
          </button>
          <button
            type="button"
            onClick={() => setVerdict("reject")}
            aria-pressed={verdict === "reject"}
            className={`flex-1 py-2 rounded text-sm font-medium ${verdict === "reject" ? "bg-red-700 text-white" : "bg-red-50 text-red-800 border border-red-200"}`}
          >
            It does not
          </button>
        </div>

        <div>
          <label htmlFor={confidenceId} className="text-sm text-charcoal-light">
            How sure are you? {Math.round(confidence * 100)}%
          </label>
          <input
            id={confidenceId}
            type="range"
            min="0"
            max="100"
            value={confidence * 100}
            onChange={(e) => setConfidence(parseInt(e.target.value, 10) / 100)}
            className="w-full"
          />
        </div>

        <div>
          <label htmlFor={reasoningId} className="mb-1 block text-sm text-charcoal-light">
            Why? (at least {MIN_REASONING} characters)
          </label>
          <textarea
            id={reasoningId}
            value={reasoning}
            onChange={(e) => setReasoning(e.target.value)}
            placeholder="e.g. The photo shows the drain grate clear of leaves, at the corner named in the mission."
            rows={3}
            maxLength={2000}
            className="w-full rounded border border-charcoal/20 px-3 py-2 text-sm"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting || !ready}
          className="w-full py-2 rounded bg-terracotta text-cream font-medium text-sm disabled:opacity-50"
        >
          {submitting ? "Submitting..." : "Submit review"}
        </button>
      </div>
    </article>
  );
}
