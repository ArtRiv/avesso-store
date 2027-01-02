// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { proxy } from "./proxy";

const visit = (cookie: string) =>
  proxy(new NextRequest("http://loja.test/sacola", { headers: { cookie } }))
    .headers.get("location");

describe("renewing before a page renders", () => {
  it("goes to the refresh route when the access token is gone", () => {
    expect(visit("av_session=1")).toContain("/api/auth/refresh?next=%2Fsacola");
  });

  it("lets the page render while renewal is paused", () => {
    expect(visit("av_session=1; av_pause=1")).toBeNull();
  });
});
