// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

vi.mock("server-only", () => ({}));

const refreshSession = vi.fn();
vi.mock("@/lib/auth/refresh", () => ({ refreshSession }));

/** The cookies the route sees and changes, by name. */
const jar = new Map<string, { value: string; [option: string]: unknown }>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => jar.get(name),
    set: (name: string, value: string, options: object) =>
      jar.set(name, { value, ...options }),
    delete: ({ name }: { name: string }) => jar.delete(name),
  }),
}));

const { GET, POST } = await import("./route");

const navigate = (next = "/sacola") =>
  GET(
    new NextRequest(
      `http://loja.test/api/auth/refresh?next=${encodeURIComponent(next)}`,
    ),
  );

beforeEach(() => {
  refreshSession.mockReset();
  jar.clear();
  jar.set("av_rt", { value: "rt-1" });
  jar.set("av_session", { value: "1" });
});

const kept = () => [jar.get("av_rt")?.value, jar.get("av_session")?.value];

describe("a refresh the API refuses with 401", () => {
  beforeEach(() => {
    refreshSession.mockRejectedValue(new ApiError(401, null, null));
  });

  it("ends the session", async () => {
    expect((await POST()).status).toBe(401);
    expect(jar.size).toBe(0);
  });

  it("sends a navigation on its way, signed out and with no pause", async () => {
    const response = await navigate();

    expect(response.headers.get("location")).toBe("http://loja.test/sacola");
    expect(jar.size).toBe(0);
  });
});

describe.each([
  ["a 429", new ApiError(429, null, 12), 429],
  ["a 500", new ApiError(500, null, null), 503],
  ["a timeout", new DOMException("no answer", "TimeoutError"), 504],
  ["a dropped connection", new TypeError("fetch failed"), 503],
])("a refresh that fails with %s", (_, failure, status) => {
  beforeEach(() => {
    refreshSession.mockRejectedValue(failure);
  });

  it("keeps the session and says why to the browser", async () => {
    const response = await POST();

    expect(response.status).toBe(status);
    expect(response.headers.get("retry-after")).toBe(
      status === 429 ? "12" : null,
    );
    expect(await response.json()).toHaveProperty("error");
    expect(kept()).toEqual(["rt-1", "1"]);
    expect(jar.has("av_pause")).toBe(false);
  });

  it("keeps the session and pauses renewal for a navigation", async () => {
    jar.set("av_at", { value: "old" });

    const response = await navigate();

    expect(response.headers.get("location")).toBe("http://loja.test/sacola");
    expect(kept()).toEqual(["rt-1", "1"]);
    // A token left behind would be one the page cannot use.
    expect(jar.has("av_at")).toBe(false);
    expect(jar.get("av_pause")).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      maxAge: 30,
    });
  });
});

it("lifts the pause once a refresh works", async () => {
  jar.set("av_pause", { value: "1" });
  refreshSession.mockResolvedValue({ accessToken: "a", refreshToken: "rt-2" });

  expect((await POST()).status).toBe(204);
  expect(jar.has("av_pause")).toBe(false);
  expect(jar.get("av_rt")?.value).toBe("rt-2");
});

it("notes that a navigation was just renewed", async () => {
  refreshSession.mockResolvedValue({ accessToken: "a", refreshToken: "rt-2" });

  await navigate();

  expect(jar.get("av_renewed")).toMatchObject({ httpOnly: true, maxAge: 30 });
});

it.each([
  ["/catalogo?pagina=2", "http://loja.test/catalogo?pagina=2"],
  ["//host.test", "http://loja.test/"],
  ["/\\host.test", "http://loja.test/"],
  ["/\t/host.test", "http://loja.test/"],
  ["/.//host.test", "http://loja.test/"],
  ["https://host.test/", "http://loja.test/"],
])("sends a navigation with next=%j to %s", async (next, location) => {
  refreshSession.mockResolvedValue({ accessToken: "a", refreshToken: "rt-2" });

  const response = await navigate(next);

  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe(location);
});
