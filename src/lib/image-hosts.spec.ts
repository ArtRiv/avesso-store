import { matchRemotePattern } from "next/dist/shared/lib/match-remote-pattern";
import { describe, expect, it } from "vitest";

import { imagePatterns, isAllowedImageUrl } from "./image-hosts";

const PROJECT = "abcd.supabase.co";
const STORAGE = `https://${PROJECT}/storage/v1/object/public`;

describe("without NEXT_PUBLIC_IMAGE_HOSTS", () => {
  it("allows no host at all", () => {
    expect(imagePatterns(undefined)).toEqual([]);
    expect(isAllowedImageUrl(`${STORAGE}/a.jpg`, undefined)).toBe(false);
    expect(isAllowedImageUrl("https://cdn.example.com/a.jpg", "")).toBe(false);
  });
});

describe("a listed Supabase project", () => {
  it.each([
    [`${STORAGE}/produtos/camiseta.jpg`, true],
    [`${STORAGE}/produtos/camiseta.jpg?width=800`, true],
    [`https://${PROJECT}/storage/v1/object/sign/produtos/a.jpg`, false],
    [`https://${PROJECT}/rest/v1/products`, false],
    [`http://${PROJECT}/storage/v1/object/public/a.jpg`, false],
    [`https://${PROJECT}:8443/storage/v1/object/public/a.jpg`, false],
    ["https://outro.supabase.co/storage/v1/object/public/a.jpg", false],
    [`https://a.${PROJECT}/storage/v1/object/public/a.jpg`, false],
    [`https://${PROJECT}.example.com/storage/v1/object/public/a`, false],
    ["/a.jpg", false],
    ["não é uma url", false],
    ["", false],
  ])("%s → %s", (src, expected) => {
    expect(isAllowedImageUrl(src, PROJECT)).toBe(expected);
  });
});

describe("the list", () => {
  it("accepts hosts pasted as a host or as a URL", () => {
    const hosts = " cdn.example.com , https://Fotos.Example.com/pasta/,*.minhaloja.com.br";

    expect(isAllowedImageUrl("https://cdn.example.com/a.jpg", hosts)).toBe(true);
    expect(isAllowedImageUrl("https://fotos.example.com/a.jpg", hosts)).toBe(true);
    expect(isAllowedImageUrl("https://img.minhaloja.com.br/a.jpg", hosts)).toBe(true);
    expect(isAllowedImageUrl("https://outro.example.com/a.jpg", hosts)).toBe(false);
  });

  it("ignores what is not a host, and wildcards over domains anyone can register under", () => {
    expect(
      imagePatterns(
        "*, **, *.com, *.com.br, **.example.com, , localhost, *.supabase.co, *.supabase.in, *.amazonaws.com, *.s3.amazonaws.com, *.cloudfront.net, *.vercel.app, *.netlify.app, *.github.io, *.pages.dev, *.r2.dev, *.imgix.net, *.googleapis.com, *.blob.core.windows.net",
      ),
    ).toEqual([]);
  });

  // next/image throws on a URL its own matcher refuses, so a disagreement in
  // that direction is a page that does not render.
  it("never allows what next/image would refuse", () => {
    const hosts = `${PROJECT},cdn.example.com,*.minhaloja.com.br`;
    const allowed = [
      `${STORAGE}/a.jpg`,
      `${STORAGE}/pasta/.oculto/a b.jpg?x=1`,
      "https://cdn.example.com/",
      "https://cdn.example.com/a/b/c.jpg?x=1#y",
      "https://img.minhaloja.com.br/a.jpg",
    ];

    for (const src of allowed) {
      expect(isAllowedImageUrl(src, hosts)).toBe(true);
      expect(
        imagePatterns(hosts).some((pattern) =>
          matchRemotePattern(pattern, new URL(src)),
        ),
      ).toBe(true);
    }
  });
});
