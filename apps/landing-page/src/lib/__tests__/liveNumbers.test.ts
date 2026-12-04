/**
 * Figures on the page come from a running instance, or are not shown.
 *
 * The page once showed "47+ problems", "120+ solutions" and "89+ missions"
 * with no instance behind them.
 */
import { describe, expect, it, vi } from "vitest";

import { fetchLiveNumbers } from "@/lib/liveNumbers";

const answer = (totals: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify({ ok: true, data: { totals } }), { status }));

const totals = {
  problemsReported: 12,
  solutionsProposed: 9,
  missionsCompleted: 4,
  activeHumans: 31,
  impactTokensDistributed: 210,
};

describe("live figures", () => {
  it("are not looked for, and not shown, when no instance is configured", async () => {
    const fetcher = vi.fn();

    await expect(fetchLiveNumbers(null, fetcher)).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("are read from the instance's public impact figures", async () => {
    const fetcher = answer(totals);

    await expect(fetchLiveNumbers("https://api.example.org", fetcher)).resolves.toEqual({
      problemsReported: 12,
      solutionsProposed: 9,
      missionsCompleted: 4,
      activePeople: 31,
    });
    expect((fetcher.mock.calls[0] as unknown as [string])[0]).toBe("https://api.example.org/api/v1/impact/dashboard");
  });

  it("show a real zero as zero", async () => {
    const zero = { problemsReported: 0, solutionsProposed: 0, missionsCompleted: 0, activeHumans: 0 };

    await expect(fetchLiveNumbers("https://api.example.org", answer(zero))).resolves.toEqual({
      problemsReported: 0,
      solutionsProposed: 0,
      missionsCompleted: 0,
      activePeople: 0,
    });
  });

  it.each([
    ["the instance answers with an error", answer(totals, 500)],
    ["the instance is rate limiting", answer(totals, 429)],
    ["a figure is missing", answer({ ...totals, missionsCompleted: undefined })],
    ["a figure is not a number", answer({ ...totals, problemsReported: "many" })],
    ["a figure is negative", answer({ ...totals, activeHumans: -1 })],
    ["the answer has no figures", answer(undefined)],
    ["the answer is not JSON", vi.fn(async () => new Response("<html>", { status: 200 }))],
    ["the instance cannot be reached", vi.fn(async () => Promise.reject(new TypeError("fetch failed")))],
  ])("are left out entirely when %s", async (_case, fetcher) => {
    await expect(fetchLiveNumbers("https://api.example.org", fetcher)).resolves.toBeNull();
  });
});
