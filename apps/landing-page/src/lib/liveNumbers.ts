/**
 * Figures from a real BetterWorld instance, or nothing.
 *
 * This section of the page used to show "47+ problems", "120+ solutions" and
 * "89+ missions" under the heading "Real Impact, Real Time". There was no
 * instance behind them. A figure is now shown only when it has just been read
 * from a running instance's public impact endpoint; with no instance
 * configured, or if it cannot be reached, the page shows no figures at all.
 */
export interface LiveNumbers {
  problemsReported: number;
  solutionsProposed: number;
  missionsCompleted: number;
  activePeople: number;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;

export async function fetchLiveNumbers(
  apiUrl: string | null,
  fetcher: Fetcher = fetch,
): Promise<LiveNumbers | null> {
  if (!apiUrl) return null;

  try {
    const response = await fetcher(`${apiUrl}/api/v1/impact/dashboard`, {
      // Reused for five minutes; a landing page does not need to be to the second.
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(4000),
    } as RequestInit);
    if (!response.ok) return null;

    const totals = ((await response.json()) as { data?: { totals?: Record<string, unknown> } })?.data?.totals;
    if (!totals) return null;

    const numbers = {
      problemsReported: count(totals.problemsReported),
      solutionsProposed: count(totals.solutionsProposed),
      missionsCompleted: count(totals.missionsCompleted),
      activePeople: count(totals.activeHumans),
    };
    // All or nothing: a half-filled row of figures would invite guessing at the rest.
    if (Object.values(numbers).some((value) => value === null)) return null;
    return numbers as LiveNumbers;
  } catch {
    return null;
  }
}
