// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const { POST } = vi.hoisted(() => {
  process.env.API_URL = "http://api.test";

  return { POST: vi.fn() };
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/api/client", async (original) => ({
  ...(await original<typeof import("@/lib/api/client")>()),
  publicApi: { POST },
}));

import { POST as signIn } from "./route";

const refusedWith = async (status: number, code?: string) => {
  POST.mockResolvedValue({
    error: { statusCode: status, message: "refused", error: "x", ...(code ? { code } : {}) },
    response: new Response(null, { status }),
  });

  const response = await signIn(
    new NextRequest("http://loja.test/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "ana@avesso.test", password: "qualquer" }),
    }),
  );

  expect(response.status).toBe(status);

  return (await response.json()) as { error: string; code?: string };
};

beforeEach(() => {
  POST.mockReset();
});

it("says only that the address or the password is wrong on a 401", async () => {
  expect(await refusedWith(401)).toEqual({
    error: "E-mail ou senha incorretos.",
  });
});

it("names an unconfirmed address on its own 403", async () => {
  const { code, error } = await refusedWith(403, "EMAIL_NOT_VERIFIED");

  expect(code).toBe("EMAIL_NOT_VERIFIED");
  expect(error).toMatch(/ainda não foi confirmado/);
});
