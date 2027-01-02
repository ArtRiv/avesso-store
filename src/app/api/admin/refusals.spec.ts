// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const customerApi = vi.hoisted(() => vi.fn());

vi.hoisted(() => {
  process.env.API_URL = "http://api.test";
});
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ customerApi }));

type Handler = (
  request: NextRequest,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

const routes = import.meta.glob("./**/route.ts", {
  eager: true,
}) as unknown as Record<string, Record<string, Handler>>;

const handlers = Object.entries(routes).flatMap(([file, route]) =>
  (["GET", "POST", "PATCH", "DELETE"] as const)
    .filter((method) => route[method])
    .map((method) => [method, file, route[method]] as const),
);

/** Enough for every handler to get as far as its call to the API. */
const BODY = {
  name: "Camisas",
  priceCents: 100,
  label: "P",
  variantIds: ["v1"],
  quantity: 1,
  serviceCode: "pac",
  code: "c",
  state: "s",
  shop_id: 1,
  selling_partner_id: "s",
  role: "operator",
  permission: "products.read",
};
const QUERY = "?code=c&state=s&email=ana%40loja.test";

/** Every call but `GET /auth/me`. */
const answer = vi.fn();

/** What the person reads: the JSON error, or the one a redirect carries. */
async function textFrom(method: string, handler: Handler) {
  const response = await handler(
    new NextRequest(`http://loja.test/api/admin/x${QUERY}`, {
      method,
      ...(method === "POST" || method === "PATCH"
        ? { body: JSON.stringify(BODY) }
        : {}),
    }),
    {
      params: Promise.resolve({
        id: "1",
        variantId: "v1",
        userId: "u2",
        permission: "products.read",
        verb: "cancel",
      }),
    },
  );
  const location = response.headers.get("location");

  return location
    ? new URL(location).searchParams.get("error")
    : ((await response.json()) as { error: string }).error;
}

function apiAnswers(status: number) {
  answer.mockImplementation(() =>
    Promise.resolve({
      error: { statusCode: status, message: "Refused", error: "Refused" },
      response: new Response(null, {
        status,
        headers: status === 429 ? { "retry-after": "30" } : {},
      }),
    }),
  );
}

beforeEach(() => {
  customerApi.mockResolvedValue({
    GET: (path: string) =>
      path === "/auth/me"
        ? Promise.resolve({
            data: {
              id: "me",
              role: "operator",
              permissions: ["products.read", "staff.manage"],
            },
            response: new Response(),
          })
        : answer(),
    POST: answer,
    PATCH: answer,
    DELETE: answer,
  });
});

describe("what every panel route says when the API refuses", () => {
  it.each(handlers)("%s %s names a missing permission", async (method, _, handler) => {
    apiAnswers(403);

    expect(await textFrom(method, handler)).toMatch(
      /permissão|não gerencia o acesso/i,
    );
  });

  it.each(handlers)("%s %s asks to wait on a 429", async (method, _, handler) => {
    apiAnswers(429);

    expect(await textFrom(method, handler)).toMatch(/^Muitas tentativas/);
  });
});

it("repeats how long to wait when a size cannot be removed yet", async () => {
  apiAnswers(429);

  const response = await routes[
    "./products/[id]/variants/[variantId]/route.ts"
  ].DELETE(new NextRequest("http://loja.test/x", { method: "DELETE" }), {
    params: Promise.resolve({ id: "1", variantId: "v1" }),
  });

  expect(response.headers.get("retry-after")).toBe("30");
});
