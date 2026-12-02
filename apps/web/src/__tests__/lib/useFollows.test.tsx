/**
 * What a follow button asks the server for.
 *
 * A leaderboard shows one follow button per row. Each button used to load the
 * person's follower counts as well, which it never displays: one request per
 * row, for every visitor, signed in or not. A page of fifty rows was fifty
 * requests against an allowance of thirty a minute for someone not signed in.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getStatus = vi.fn();
const getCounts = vi.fn();

vi.mock("../../lib/humanApi", () => ({
  followsApi: {
    getStatus: (id: string) => getStatus(id),
    getCounts: (id: string) => getCounts(id),
    follow: vi.fn(),
    unfollow: vi.fn(),
    getFollowing: vi.fn(),
    getFollowers: vi.fn(),
  },
}));

import { useFollows } from "../../hooks/useFollows";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("useFollows", () => {
  beforeEach(() => {
    getStatus.mockReset().mockResolvedValue({ ok: true, data: { isFollowing: true, isFollowedBy: false } });
    getCounts.mockReset().mockResolvedValue({ ok: true, data: { followersCount: 7, followingCount: 3 } });
    localStorage.clear();
  });

  it("a follow button asks nothing of the server for a visitor who is not signed in", async () => {
    const { result } = renderHook(() => useFollows("person-1", { withCounts: false }), { wrapper });

    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(getCounts).not.toHaveBeenCalled();
    expect(getStatus).not.toHaveBeenCalled();
    expect(result.current.isFollowing).toBe(false);
    expect(result.current.statusLoading).toBe(false);
  });

  it("a follow button asks only whether a signed-in person follows them", async () => {
    localStorage.setItem("bw_human_access_token", "access-token");

    const { result } = renderHook(() => useFollows("person-1", { withCounts: false }), { wrapper });

    await waitFor(() => expect(result.current.isFollowing).toBe(true));
    expect(getStatus).toHaveBeenCalledTimes(1);
    expect(getCounts).not.toHaveBeenCalled();
  });

  it("a profile header still loads the counts it shows", async () => {
    const { result } = renderHook(() => useFollows("person-1"), { wrapper });

    await waitFor(() => expect(result.current.followersCount).toBe(7));
    expect(result.current.followingCount).toBe(3);
    expect(getCounts).toHaveBeenCalledTimes(1);
  });
});
