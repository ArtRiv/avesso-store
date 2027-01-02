import { describe, expect, it, vi } from "vitest";

import { readPhotos } from "./product-photos";

vi.mock("@/lib/catalog", () => ({ getProduct: vi.fn() }));

describe("readPhotos", () => {
  it("reads each piece once, however many sizes of it are in the list", async () => {
    const read = vi.fn(async (id: string) => ({ imageUrls: [`${id}.jpg`] }));

    expect(await readPhotos(["a", "b", "a"], read)).toEqual({
      a: ["a.jpg"],
      b: ["b.jpg"],
    });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("leaves a piece without photos when it is gone or the read fails", async () => {
    const read = async (id: string) => {
      if (id === "falhou") {
        throw new Error("503");
      }

      return id === "sumiu" ? null : { imageUrls: ["ok.jpg"] };
    };

    expect(await readPhotos(["falhou", "sumiu", "ok"], read)).toEqual({
      falhou: [],
      sumiu: [],
      ok: ["ok.jpg"],
    });
  });
});
