// @vitest-environment node
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("server-only", () => ({}));

/** Accepts every connection and never answers, as a stuck API does. */
let server: Server;
let received: string[];
/** The limits the client asked for; each one really runs out after 30ms. */
let limits: number[];

beforeAll(async () => {
  server = createServer((request) => {
    received.push(`${request.method} ${request.url}`);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  vi.stubEnv(
    "API_URL",
    `http://localhost:${(server.address() as AddressInfo).port}`,
  );
});

afterAll(() => {
  vi.unstubAllEnvs();
  server.closeAllConnections();
  server.close();
});

beforeEach(() => {
  received = [];
  limits = [];

  const realSetTimeout = globalThis.setTimeout;

  vi.spyOn(globalThis, "setTimeout").mockImplementation(((
    run: () => void,
    ms?: number,
  ) => {
    // The client's own limits are the only timers this long.
    if (ms === undefined || ms < 5_000) {
      return realSetTimeout(run, ms);
    }

    limits.push(ms);

    return realSetTimeout(run, 30);
  }) as typeof setTimeout);
});

afterEach(() => vi.restoreAllMocks());

describe("API clients against an API that never answers", () => {
  it("gives up quickly on the catalogue", async () => {
    const { BRIEF_MS, catalogApi } = await import("./client");

    await expect(catalogApi.GET("/categories")).rejects.toMatchObject({
      name: "TimeoutError",
    });
    expect(limits).toEqual([BRIEF_MS]);
  });

  it("waits out a cold start to sign in, and sends the request once", async () => {
    const { PATIENT_MS, publicApi } = await import("./client");

    await expect(
      publicApi.POST("/auth/login", {
        body: { email: "ana@avesso.test", password: "qualquer" },
      }),
    ).rejects.toMatchObject({ name: "TimeoutError" });
    expect(limits).toEqual([PATIENT_MS]);
    expect(PATIENT_MS).toBeGreaterThan(55_000);
    await vi.waitFor(() => expect(received).toContain("POST /auth/login"));
    expect(received.filter((line) => line.startsWith("POST"))).toHaveLength(1);
  });

  it("gives up even when fetch ignores the signal", async () => {
    const { catalogApi } = await import("./client");

    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    await expect(catalogApi.GET("/categories")).rejects.toMatchObject({
      name: "TimeoutError",
    });
  });

  it("hands the cache settings to Next, which reads them from the options", async () => {
    const { catalogApi } = await import("./client");
    const next = { revalidate: 30, tags: ["products"] };
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json([]));

    await catalogApi.GET("/categories", { next });
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({ next });
  });

  it("never lets a customer's answer into a cache", async () => {
    const { apiAs } = await import("./client");
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({}));

    await apiAs("t").GET("/cart");
    expect((fetch.mock.calls[0]?.[0] as Request).cache).toBe("no-store");
  });

  it("is patient for a customer unless the caller can do without", async () => {
    const { apiAs, BRIEF_MS, PATIENT_MS } = await import("./client");

    await expect(apiAs("t").GET("/cart")).rejects.toThrow();
    await expect(apiAs("t", BRIEF_MS).GET("/cart")).rejects.toThrow();
    expect(limits).toEqual([PATIENT_MS, BRIEF_MS]);
  });
});

describe("API clients against an address that answers with a redirect", () => {
  /** Answers every call with a redirect to `/moved`, which would succeed. */
  let moving: Server;
  let asked: string[];

  beforeAll(async () => {
    moving = createServer((request, response) => {
      asked.push(`${request.method} ${request.url}`);

      if (request.url === "/moved") {
        response.setHeader("content-type", "application/json").end("[]");
      } else {
        response.writeHead(307, { location: "/moved" }).end();
      }
    });
    await new Promise<void>((resolve) => moving.listen(0, resolve));
  });

  afterAll(() => {
    moving.closeAllConnections();
    moving.close();
  });

  beforeEach(() => {
    asked = [];
    vi.resetModules();
    vi.stubEnv(
      "API_URL",
      `http://localhost:${(moving.address() as AddressInfo).port}`,
    );
  });

  it.each([
    [
      "a customer's read",
      "GET /cart",
      async () => (await import("./client")).apiAs("t").GET("/cart"),
    ],
    [
      "a customer's write",
      "POST /orders/o1/cancel",
      async () =>
        (await import("./client"))
          .apiAs("t")
          .POST("/orders/{id}/cancel", { params: { path: { id: "o1" } } }),
    ],
    [
      "a sign-in",
      "POST /auth/login",
      async () =>
        (await import("./client")).publicApi.POST("/auth/login", {
          body: { email: "ana@avesso.test", password: "qualquer" },
        }),
    ],
  ])("stops at the first answer on %s", async (_, first, call) => {
    const failure: unknown = await call().catch((error: unknown) => error);

    expect(asked).toEqual([first]);
    expect(failure).toBeInstanceOf(TypeError);

    // To a route and to a page, that is an API that cannot be reached.
    const { errorResponse } = await import("@/lib/auth/api-response");
    const { nullWhenDown } = await import("./unavailable");
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(errorResponse(failure, {}).status).toBe(502);
    expect(await nullWhenDown(Promise.reject(failure as Error))).toBeNull();
  });

  it("follows it for the catalogue, which says nothing about who asks", async () => {
    const { catalogApi } = await import("./client");

    expect((await catalogApi.GET("/categories")).data).toEqual([]);
    expect(asked).toEqual(["GET /categories", "GET /moved"]);
  });
});
