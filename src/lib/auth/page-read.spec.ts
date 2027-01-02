// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

import { readAsCustomer } from "./page-read";

vi.mock("server-only", () => ({}));

const jar = new Set<string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({ has: (name: string) => jar.has(name) }),
}));

beforeEach(() => jar.clear());

const refused = () => Promise.reject(new ApiError(401, null, null));

/** Where the page is sent instead of rendering. */
async function sentTo(read: () => Promise<unknown>) {
  const { digest } = (await readAsCustomer("/sacola?a=1", read).catch(
    (error: unknown) => error,
  )) as { digest: string };

  return digest.split(";")[2];
}

it("passes the answer through", async () => {
  await expect(readAsCustomer("/sacola", async () => 1)).resolves.toBe(1);
});

it("renews a session whose token the API refuses", async () => {
  expect(await sentTo(refused)).toBe(
    "/renovar-sessao?next=%2Fsacola%3Fa%3D1",
  );
});

it("asks to sign in when a renewed token is refused too", async () => {
  jar.add("av_renewed");

  expect(await sentTo(refused)).toBe("/entrar?next=%2Fsacola%3Fa%3D1");
});

it("leaves every other failure to the page", async () => {
  const failure = new ApiError(503, null, null);

  await expect(
    readAsCustomer("/sacola", () => Promise.reject(failure)),
  ).rejects.toBe(failure);
});
