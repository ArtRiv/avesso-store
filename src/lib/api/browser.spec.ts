import { afterEach, describe, expect, it, vi } from "vitest";

import { apiFetch, renewalFailed, SessionEndedError } from "./browser";

/** A call that meets an expired token, then a refresh answered with `status`. */
function expiredThenRefresh(status: number) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) =>
      path === "/api/auth/refresh"
        ? new Response(JSON.stringify({ error: "agora não" }), { status })
        : new Response(null, { status: 401 }),
    ),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("apiFetch when the token cannot be renewed", () => {
  it("ends the session on a 401", async () => {
    expiredThenRefresh(401);

    await expect(apiFetch("/api/cart")).rejects.toThrow(SessionEndedError);
  });

  it.each([429, 503, 504])("passes a %i on to the caller", async (status) => {
    expiredThenRefresh(status);

    const [first, second] = await Promise.all([
      apiFetch("/api/cart"),
      apiFetch("/api/orders"),
    ]);

    // One refresh answers both, and each can still read why.
    for (const response of [first, second]) {
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ error: "agora não" });
      expect(renewalFailed(response)).toBe(true);
    }
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("answers for the refresh when its connection drops", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string) => {
        if (path === "/api/auth/refresh") throw new TypeError("Failed to fetch");

        return new Response(null, { status: 401 });
      }),
    );

    const response = await apiFetch("/api/orders");

    expect(response.status).toBe(503);
    expect(renewalFailed(response)).toBe(true);
  });
});
