// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "./errors";
import { nullWhenDown } from "./unavailable";

const fail = (error: unknown) => nullWhenDown(Promise.reject(error));

describe("nullWhenDown", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("passes an answer through", async () => {
    await expect(nullWhenDown(Promise.resolve([]))).resolves.toEqual([]);
  });

  it.each([
    ["a timeout", new DOMException("Too slow", "TimeoutError")],
    ["a refused connection", new TypeError("fetch failed")],
    ["a server error", new ApiError(503, null, null)],
  ])("is null after %s, and logs it", async (_, error) => {
    await expect(fail(error)).resolves.toBeNull();
    expect(console.error).toHaveBeenCalledOnce();
  });

  it("does not hide a request the API refused", async () => {
    await expect(fail(new ApiError(400, null, null))).rejects.toThrow(ApiError);
  });
});
