/**
 * When is a person signed out?
 *
 * Only when the server says the session is no longer valid. A rate limit, a
 * server error or a dropped connection must not throw away the stored tokens.
 */
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dashboardGet = vi.fn();

vi.mock("../../lib/humanApi", () => ({
  dashboardApi: { get: () => dashboardGet() },
  humanAuthApi: { login: vi.fn(), exchangeOAuthCode: vi.fn(), logout: vi.fn() },
}));

import { useHumanAuth } from "../../hooks/useHumanAuth";

const user = { id: "u1", email: "nia@example.org", displayName: "Nia", avatarUrl: null, emailVerified: true };

function storedSession() {
  return { access: localStorage.getItem("bw_human_access_token"), refresh: localStorage.getItem("bw_human_refresh_token") };
}

async function settle() {
  const hook = renderHook(() => useHumanAuth());
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook.result.current;
}

describe("useHumanAuth", () => {
  beforeEach(() => {
    dashboardGet.mockReset();
    localStorage.clear();
    localStorage.setItem("bw_human_access_token", "access-token");
    localStorage.setItem("bw_human_refresh_token", "refresh-token");
  });

  it("is signed in when the server recognises the session", async () => {
    dashboardGet.mockResolvedValue({ ok: true, data: { user } });

    const auth = await settle();

    expect(auth.isAuthenticated).toBe(true);
    expect(auth.user).toEqual(user);
  });

  it.each(["UNAUTHORIZED", "TOKEN_EXPIRED", "USER_NOT_FOUND"])("ends the session when the server answers %s", async (code) => {
    dashboardGet.mockResolvedValue({ ok: false, error: { code, message: "no" } });

    const auth = await settle();

    expect(auth.isAuthenticated).toBe(false);
    expect(storedSession()).toEqual({ access: null, refresh: null });
  });

  it.each(["RATE_LIMITED", "INTERNAL_ERROR", "SERVICE_UNAVAILABLE", "NETWORK_ERROR", "INVALID_RESPONSE"])(
    "keeps the session through a passing failure (%s)",
    async (code) => {
      dashboardGet.mockResolvedValue({ ok: false, error: { code, message: "try again" } });

      await settle();

      expect(storedSession()).toEqual({ access: "access-token", refresh: "refresh-token" });
    },
  );

  it("keeps the session when the request throws", async () => {
    dashboardGet.mockRejectedValue(new Error("boom"));

    await settle();

    expect(storedSession()).toEqual({ access: "access-token", refresh: "refresh-token" });
  });

  it("is signed out, without asking the server, when there is no token", async () => {
    localStorage.clear();

    const auth = await settle();

    expect(auth.isAuthenticated).toBe(false);
    expect(dashboardGet).not.toHaveBeenCalled();
  });
});
