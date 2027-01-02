import "server-only";

import { cache } from "react";

import { BRIEF_MS, unwrap } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { customerApi } from "@/lib/auth/session";

type Cart = components["schemas"]["CartResponse"];

/**
 * The bag as a detail of some other page — the header's count, the button on a
 * product page — or null when there is none to read.
 *
 * Null covers two cases on purpose. An anonymous visitor has no guest cart, and
 * a failed read must not take down a page that is about something else: a
 * missing number is better than a broken page. The bag's own screen does not
 * use this; there, a failure has to be shown.
 *
 * Memoised per render, so every reader on a page shares one request.
 */
export const peekCart = cache(async (): Promise<Cart | null> => {
  const api = await customerApi(BRIEF_MS);

  if (!api) {
    return null;
  }

  try {
    return unwrap(await api.GET("/cart"));
  } catch {
    return null;
  }
});
