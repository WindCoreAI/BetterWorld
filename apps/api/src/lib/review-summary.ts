/**
 * What a person has waiting for them in the evidence pipeline: the state of
 * the evidence they submitted, and the evidence from others that is waiting
 * for their review.
 *
 * The dashboard has had cards for both since evidence verification was built,
 * but the API never sent their data, so they never rendered — and nobody was
 * ever told there was something for them to review.
 */
import { evidence, peerReviews } from "@betterworld/db";
import { sql } from "drizzle-orm";

import type { DbOrTx } from "./content-status.js";

export interface ReviewSummary {
  /** Evidence this person submitted. */
  evidenceStatus: { pending: number; verified: number; rejected: number };
  peerReviews: {
    /** Evidence from other people, in peer review, that this person has not voted on yet. */
    pendingCount: number;
    /** Votes this person has cast. */
    completed: number;
  };
}

export async function getReviewSummary(db: DbOrTx, humanId: string): Promise<ReviewSummary> {
  const rows = (await db.execute(sql`
    SELECT
      (SELECT count(*)::int FROM ${evidence}
        WHERE ${evidence.submittedByHumanId} = ${humanId}
          AND ${evidence.verificationStage} NOT IN ('verified', 'rejected')) AS evidence_pending,
      (SELECT count(*)::int FROM ${evidence}
        WHERE ${evidence.submittedByHumanId} = ${humanId}
          AND ${evidence.verificationStage} = 'verified') AS evidence_verified,
      (SELECT count(*)::int FROM ${evidence}
        WHERE ${evidence.submittedByHumanId} = ${humanId}
          AND ${evidence.verificationStage} = 'rejected') AS evidence_rejected,
      (SELECT count(*)::int FROM ${evidence}
        WHERE ${evidence.verificationStage} = 'peer_review'
          AND ${evidence.submittedByHumanId} <> ${humanId}
          AND NOT EXISTS (
            SELECT 1 FROM ${peerReviews}
            WHERE ${peerReviews.evidenceId} = ${evidence.id}
              AND ${peerReviews.reviewerHumanId} = ${humanId}
          )) AS reviews_pending,
      (SELECT count(*)::int FROM ${peerReviews}
        WHERE ${peerReviews.reviewerHumanId} = ${humanId}) AS reviews_completed
  `)) as unknown as Array<Record<string, number | null>>;

  const row = rows[0] ?? {};
  return {
    evidenceStatus: {
      pending: Number(row.evidence_pending ?? 0),
      verified: Number(row.evidence_verified ?? 0),
      rejected: Number(row.evidence_rejected ?? 0),
    },
    peerReviews: {
      pendingCount: Number(row.reviews_pending ?? 0),
      completed: Number(row.reviews_completed ?? 0),
    },
  };
}
