import { describe, expect, it } from "vitest";

import { openApiSource } from "../../../scripts/openapi-source.mjs";

const MAIN =
  "https://raw.githubusercontent.com/ArtRiv/commerce-core/main/openapi.json";

describe("openApiSource", () => {
  it("reads the contract from commerce-core's main by default", () => {
    expect(openApiSource({})).toBe(MAIN);
    expect(openApiSource({ OPENAPI_SOURCE: "" })).toBe(MAIN);
  });

  it("does not derive the document from the running API", () => {
    expect(openApiSource({ API_URL: "https://api.example.test" })).toBe(MAIN);
  });

  it("takes a local file or a URL from OPENAPI_SOURCE", () => {
    expect(
      openApiSource({ OPENAPI_SOURCE: "../commerce-core/openapi.json" }),
    ).toBe("../commerce-core/openapi.json");
  });
});
