// @vitest-environment node
import { expect, it, vi } from "vitest";

import { errorResponse } from "./api-response";

vi.mock("server-only", () => ({}));

it("answers a timeout with 504 and never promises that nothing happened", async () => {
  const timeout = new DOMException("Too slow", "TimeoutError");

  const shared = errorResponse(timeout, {});
  expect(shared.status).toBe(504);
  expect((await shared.json()).error).toContain("confira antes de tentar");

  const own = errorResponse(timeout, { 504: "Veja Meus pedidos." });
  expect(await own.json()).toEqual({ error: "Veja Meus pedidos." });
});

it("still answers a refused connection with 502", () => {
  expect(errorResponse(new TypeError("fetch failed"), {}).status).toBe(502);
});
