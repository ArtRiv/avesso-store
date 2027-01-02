// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

const api = { GET: vi.fn(), POST: vi.fn(), PATCH: vi.fn(), DELETE: vi.fn() };
/** What `GET /auth/me` answers; every other GET goes to `api.GET`. */
const me = vi.fn();
const customerApi = vi.hoisted(() => vi.fn());

vi.hoisted(() => {
  process.env.API_URL = "http://api.test";
});
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ customerApi }));

import { GET } from "./route";
import { DELETE } from "./[userId]/permissions/[permission]/route";
import { POST } from "./[userId]/permissions/route";
import { PATCH } from "./[userId]/role/route";

const URL_BASE = "http://loja.test/api/admin/staff";

function request(method: string, body?: unknown, query = "") {
  return new NextRequest(`${URL_BASE}${query}`, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function context<T>(params: T) {
  return { params: Promise.resolve(params) };
}

const ok = (data: unknown) => ({
  data,
  response: new Response(null, { status: 200 }),
});

const refused = (status: number, headers?: HeadersInit) => ({
  error: { statusCode: status, message: "refused", error: "x" },
  response: new Response(null, { status, headers }),
});

async function errorOf(response: Response) {
  return ((await response.json()) as { error: string }).error;
}

const lookup = () =>
  GET(request("GET", undefined, "?email=ana%40loja.test"));
const changeRole = (userId: string, role = "customer") =>
  PATCH(request("PATCH", { role }), context({ userId }));
const grant = (permission: string) =>
  POST(request("POST", { permission }), context({ userId: "u2" }));
const revoke = (permission: string) =>
  DELETE(request("DELETE"), context({ userId: "u2", permission }));

beforeEach(() => {
  vi.resetAllMocks();
  customerApi.mockResolvedValue({
    ...api,
    GET: (path: string, init?: unknown) =>
      path === "/auth/me" ? me() : api.GET(path, init),
  });
  me.mockResolvedValue(ok({ id: "me", permissions: ["staff.manage"] }));
});

describe("who may call the staff routes", () => {
  it.each([
    ["list", () => lookup()],
    ["role", () => changeRole("u2")],
    ["grant", () => grant("products.create")],
    ["revoke", () => revoke("products.create")],
  ])("%s refuses an operator without staff.manage", async (_, call) => {
    me.mockResolvedValue(ok({ id: "me", permissions: ["orders.read"] }));

    const response = await call();

    expect(response.status).toBe(403);
    expect(await errorOf(response)).toMatch(/não gerencia o acesso/);
    for (const method of Object.values(api)) {
      expect(method).not.toHaveBeenCalled();
    }
  });

  it("answers 401 without a session, so the browser can refresh", async () => {
    customerApi.mockResolvedValue(null);

    expect((await lookup()).status).toBe(401);
  });

  it("answers 401 when the token has expired", async () => {
    me.mockResolvedValue(refused(401));

    expect((await lookup()).status).toBe(401);
  });

  it("asks who is calling once per action", async () => {
    api.POST.mockResolvedValue(ok({ id: "u2" }));

    await grant("products.create");

    expect(me).toHaveBeenCalledTimes(1);
  });

  it.each([429, 500, 503])(
    "passes a %i on as what it is, not as a missing permission",
    async (status) => {
      me.mockResolvedValue(refused(status, { "retry-after": "7" }));

      const response = await lookup();

      expect(response.status).toBe(status);
      expect(await errorOf(response)).not.toMatch(/não gerencia/);
      expect(response.headers.get("retry-after")).toBe(
        status === 429 ? "7" : null,
      );
      expect(api.GET).not.toHaveBeenCalled();
    },
  );
});

describe("GET /api/admin/staff", () => {
  it("forwards the exact address", async () => {
    api.GET.mockResolvedValue(ok({ items: [], total: 0 }));

    await GET(request("GET", undefined, "?email=ana%40loja.test"));

    expect(api.GET).toHaveBeenCalledWith("/staff", {
      params: { query: { email: "ana@loja.test" } },
    });
  });

  it("refuses a lookup with no address", async () => {
    expect((await GET(request("GET"))).status).toBe(400);
    expect(api.GET).not.toHaveBeenCalled();
  });
});

describe("changing a role", () => {
  it("sends the role and hands back the account", async () => {
    api.PATCH.mockResolvedValue(ok({ id: "u2", role: "operator" }));

    const response = await changeRole("u2", "operator");

    expect(await response.json()).toEqual({ id: "u2", role: "operator" });
    expect(api.PATCH).toHaveBeenCalledWith("/staff/{userId}/role", {
      params: { path: { userId: "u2" } },
      body: { role: "operator" },
    });
  });

  it("explains a 409 on the caller's own account", async () => {
    api.PATCH.mockResolvedValue(refused(409));

    expect(await errorOf(await changeRole("me"))).toMatch(
      /não pode trocar o próprio papel/,
    );
  });

  it("explains a 409 on somebody else as the last administrator", async () => {
    api.PATCH.mockResolvedValue(refused(409));

    expect(await errorOf(await changeRole("u2"))).toMatch(/sem ninguém/);
  });

  it("passes the API's 403 on in pt-BR", async () => {
    api.PATCH.mockRejectedValue(new ApiError(403, null, null));

    const response = await changeRole("u2");

    expect(response.status).toBe(403);
    expect(await errorOf(response)).toMatch(/não gerencia o acesso/);
  });
});

describe("granting and revoking", () => {
  it("explains that nobody grants to themselves", async () => {
    api.POST.mockResolvedValue(refused(409));

    expect(await errorOf(await grant("products.create"))).toMatch(
      /não pode conceder permissões para a própria conta/,
    );
  });

  it("explains that the last administrator cannot step down", async () => {
    api.DELETE.mockResolvedValue(refused(409));

    expect(await errorOf(await revoke("staff.manage"))).toMatch(/sem ninguém/);
  });

  it("says that a permission from the role moves with the role", async () => {
    api.DELETE.mockResolvedValue(refused(404));

    expect(await errorOf(await revoke("orders.read"))).toMatch(/trocando o papel/);
  });

  it("refuses a permission outside the catalogue", async () => {
    expect((await grant("tudo")).status).toBe(400);
    expect((await revoke("toString")).status).toBe(400);
    expect(api.POST).not.toHaveBeenCalled();
    expect(api.DELETE).not.toHaveBeenCalled();
  });
});
