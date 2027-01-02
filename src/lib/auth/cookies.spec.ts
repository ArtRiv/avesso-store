// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import { setSession } from "./cookies";

vi.mock("server-only", () => ({}));

const jwt = (claims: object) =>
  `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;

/** How long the access cookie written for this token lasts, in seconds. */
function lifetime(accessToken: string) {
  const set = vi.fn();
  const store = { set, delete: vi.fn(), get: () => undefined };

  setSession(store as never, { accessToken, refreshToken: "r" });

  const call = set.mock.calls.find(([name]) => name === "av_at");

  return (call?.[2] as { maxAge: number }).maxAge;
}

afterEach(() => vi.useRealTimers());

describe("the access cookie", () => {
  it("ends just before the token does, whatever this clock says", () => {
    expect(lifetime(jwt({ iat: 1_000, exp: 1_300 }))).toBe(290);
    expect(lifetime(jwt({ iat: 1_000, exp: 4_600 }))).toBe(3_590);
  });

  it("counts from now for a token that does not say when it was issued", () => {
    vi.useFakeTimers({ now: 1_000_000 });

    expect(lifetime(jwt({ exp: 1_600 }))).toBe(590);
  });

  it("never asks for a renewal on every page", () => {
    expect(lifetime(jwt({ iat: 1_000, exp: 1_005 }))).toBe(30);
  });

  it.each(["opaque", "a.b.c", jwt({})])(
    "lasts fifteen minutes when %j says nothing",
    (token) => {
      expect(lifetime(token)).toBe(900);
    },
  );
});
