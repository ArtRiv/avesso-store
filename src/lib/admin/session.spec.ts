// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const GET = vi.hoisted(() => {
  process.env.API_URL = "http://api.test";

  return vi.fn();
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ customerApi: async () => ({ GET }) }));
vi.mock("next/navigation", () => ({
  redirect: (href: string) => {
    throw new Error(`redirect ${href}`);
  },
  unstable_rethrow: () => {},
}));

import AdminIndex from "@/app/admin/page";

import { withAdminApi } from "./route";
import { adminAccess, openSections, requireAdminApi } from "./session";

function signedInWith(...permissions: string[]) {
  GET.mockResolvedValue({
    data: { id: "me", role: "customer", permissions },
    response: new Response(null, { status: 200 }),
  });
}

beforeEach(() => {
  GET.mockReset();
});

describe("who the panel opens for", () => {
  it.each(["staff.manage", "integrations.read", "integrations.manage"])(
    "opens for a customer holding only %s",
    async (permission) => {
      signedInWith(permission);

      expect(await adminAccess()).toBe("granted");
    },
  );

  it.each([429, 500, 503])("is busy, not closed, on a %i", async (status) => {
    GET.mockResolvedValue({ response: new Response(null, { status }) });

    expect(await adminAccess()).toBe("busy");
    await expect(requireAdminApi()).rejects.toThrow("ocupado");
    await expect(AdminIndex()).rejects.toThrow("ocupado");
  });

  it("is busy when the API cannot be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    GET.mockRejectedValue(new TypeError("fetch failed"));

    expect(await adminAccess()).toBe("busy");
    expect(await openSections()).toEqual([]);
  });

  it("answers a panel route with a 503 while it is busy", async () => {
    GET.mockResolvedValue({ response: new Response(null, { status: 429 }) });
    const call = vi.fn();

    expect((await withAdminApi({}, call)).status).toBe(503);
    expect(call).not.toHaveBeenCalled();
  });

  it("asks to sign in again on a 401", async () => {
    GET.mockResolvedValue({ response: new Response(null, { status: 401 }) });

    expect(await adminAccess()).toBe("signed-out");
  });

  it("stays closed for a shopper", async () => {
    signedInWith();

    expect(await adminAccess()).toBe("denied");
  });
});

describe("where the panel opens", () => {
  it.each([
    ["products.read", "/admin/produtos"],
    ["orders.read", "/admin/pedidos"],
    ["reports.read", "/admin/relatorios"],
    ["integrations.manage", "/admin/integracoes"],
    ["staff.manage", "/admin/acesso"],
  ])("sends somebody with only %s to %s", async (permission, href) => {
    signedInWith(permission);

    await expect(AdminIndex()).rejects.toThrow(`redirect ${href}`);
  });

  it("offers only the screens the account can read", async () => {
    signedInWith("orders.read", "orders.cancel", "staff.manage");

    expect(await openSections()).toEqual(["/admin/pedidos", "/admin/acesso"]);
  });

  it("does not loop when no screen opens", async () => {
    signedInWith("products.create");

    await expect(AdminIndex()).resolves.toBeTruthy();
  });

  it("sends a typed address the account cannot read back to the start", async () => {
    signedInWith("staff.manage");

    await expect(requireAdminApi("/admin/produtos")).rejects.toThrow(
      "redirect /admin",
    );
    await expect(requireAdminApi("/admin/acesso")).resolves.toBeTruthy();
  });
});
