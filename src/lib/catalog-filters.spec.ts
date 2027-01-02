import { describe, expect, it } from "vitest";

import { parseFilters } from "./catalog-filters";

describe("parseFilters", () => {
  it("cuts a search typed into the address to what the API takes", () => {
    expect(parseFilters({ busca: "a".repeat(300) }).search).toBe(
      "a".repeat(200),
    );
    expect(parseFilters({ busca: "moletom" }).search).toBe("moletom");
  });
});
