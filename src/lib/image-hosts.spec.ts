import { matchRemotePattern } from "next/dist/shared/lib/match-remote-pattern";
import { describe, expect, it } from "vitest";

import { imagePatterns, isAllowedImageUrl } from "./image-hosts";

const STORAGE = "https://abcd.supabase.co/storage/v1/object/public";

describe("isAllowedImageUrl", () => {
  it.each([
    [`${STORAGE}/produtos/camiseta.jpg`, true],
    [`${STORAGE}/produtos/camiseta.jpg?width=800`, true],
    ["https://abcd.supabase.co/storage/v1/object/sign/produtos/a.jpg", false],
    ["https://abcd.supabase.co/rest/v1/products", false],
    ["http://abcd.supabase.co/storage/v1/object/public/a.jpg", false],
    ["https://abcd.supabase.co:8443/storage/v1/object/public/a.jpg", false],
    ["https://a.b.supabase.co/storage/v1/object/public/a.jpg", false],
    ["https://supabase.co/storage/v1/object/public/a.jpg", false],
    ["https://abcd.supabase.co.example.com/storage/v1/object/public/a", false],
    ["https://cdn.example.com/a.jpg", false],
    ["/a.jpg", false],
    ["não é uma url", false],
    ["", false],
  ])("%s → %s", (src, expected) => {
    expect(isAllowedImageUrl(src, undefined)).toBe(expected);
  });

  it("accepts extra hosts, pasted as a host or as a URL", () => {
    const extra = " cdn.example.com , https://Fotos.Example.com/pasta/,*.imgix.net";

    expect(isAllowedImageUrl("https://cdn.example.com/a.jpg", extra)).toBe(true);
    expect(isAllowedImageUrl("https://fotos.example.com/a.jpg", extra)).toBe(true);
    expect(isAllowedImageUrl("https://loja.imgix.net/a.jpg", extra)).toBe(true);
    expect(isAllowedImageUrl("https://outro.example.com/a.jpg", extra)).toBe(false);
    expect(isAllowedImageUrl(`${STORAGE}/a.jpg`, extra)).toBe(true);
  });

  it("ignores entries that are not a host, wildcards included", () => {
    expect(imagePatterns("*, **, *.com, **.example.com, , localhost")).toEqual(
      imagePatterns(undefined),
    );
  });

  // next/image throws on a URL its own matcher refuses, so a disagreement in
  // that direction is a page that does not render.
  it("never allows what next/image would refuse", () => {
    const extra = "cdn.example.com,*.imgix.net";
    const allowed = [
      `${STORAGE}/a.jpg`,
      `${STORAGE}/pasta/.oculto/a b.jpg?x=1`,
      "https://cdn.example.com/",
      "https://cdn.example.com/a/b/c.jpg?x=1#y",
      "https://loja.imgix.net/a.jpg",
    ];

    for (const src of allowed) {
      expect(isAllowedImageUrl(src, extra)).toBe(true);
      expect(
        imagePatterns(extra).some((pattern) =>
          matchRemotePattern(pattern, new URL(src)),
        ),
      ).toBe(true);
    }
  });
});
