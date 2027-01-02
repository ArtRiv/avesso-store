// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { incoming } = vi.hoisted(() => {
  process.env.API_URL = "http://api.test";

  return { incoming: { current: new Headers() } };
});

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => incoming.current }));

import { apiAs, catalogApi, publicApi } from "./client";

const SECRET = "s".repeat(32);
const ADDRESS = "203.0.113.7";

/** What the API would be sent by one call of this client. */
async function sentBy(call: () => Promise<unknown>) {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({}));

  await call();

  const { headers } = fetch.mock.calls.at(-1)?.[0] as Request;

  return {
    secret: headers.get("x-storefront-secret"),
    ip: headers.get("x-storefront-client-ip"),
  };
}

const asVisitor = () =>
  sentBy(() =>
    publicApi.POST("/auth/refresh", { body: { refreshToken: "r" } }),
  );

const NEITHER = { secret: null, ip: null };

beforeEach(() => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("STOREFRONT_SECRET", SECRET);
  incoming.current = new Headers({ "x-vercel-forwarded-for": ADDRESS });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("calls made for a visitor", () => {
  it("carry the secret and the visitor's address", async () => {
    const both = { secret: SECRET, ip: ADDRESS };

    expect(await asVisitor()).toEqual(both);
    expect(await sentBy(() => apiAs("t").GET("/cart"))).toEqual(both);
  });

  it("take the address from x-real-ip without the other header", async () => {
    incoming.current = new Headers({ "x-real-ip": "2001:db8::1" });

    expect((await asVisitor()).ip).toBe("2001:db8::1");
  });

  it.each([
    ["no address header", {}],
    ["a list of addresses", { "x-real-ip": "203.0.113.7, 10.0.0.1" }],
    ["something that is not an address", { "x-real-ip": "unknown" }],
    ["a header the host does not write", { "x-forwarded-for": ADDRESS }],
  ])("send neither header with %s", async (_, headers) => {
    incoming.current = new Headers(headers as Record<string, string>);

    expect(await asVisitor()).toEqual(NEITHER);
  });

  it.each(["", "short"])("send neither header with the secret %j", async (value) => {
    vi.stubEnv("STOREFRONT_SECRET", value);

    expect(await asVisitor()).toEqual(NEITHER);
  });

  it("send neither header off Vercel, where a visitor can write them", async () => {
    vi.stubEnv("VERCEL", "");

    expect(await asVisitor()).toEqual(NEITHER);
  });
});

it("the catalogue, shared between visitors, never says who is asking", async () => {
  expect(await sentBy(() => catalogApi.GET("/categories"))).toEqual(NEITHER);
});
