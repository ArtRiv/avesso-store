import "server-only";

import { redirect, unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { apiAs } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { customerApi } from "@/lib/auth/session";

import { sectionsFor, type SectionHref } from "./sections";

/**
 * Whether this session may run the back office — asked of the API, because
 * nothing else can answer it.
 *
 * There is no `/auth/me`, no `/users/me`, no route of any kind that reports
 * the caller's permissions, and the access token carries only `{ sub }`: the
 * backend resolves permissions from the database on every request, which is
 * exactly what makes a revoked permission revoked *now* rather than in fifteen
 * minutes. Decoding the token would learn nothing, and caching an answer
 * across requests would give back the staleness the backend went out of its
 * way to avoid.
 *
 * So the panel asks a question only an operator can be answered: `status` on
 * `GET /products` REQUIRES `products.read` and is a 403 without it — the spec
 * is explicit that it is refused rather than silently ignored. `perPage=1`
 * because the answer is the status code; the body is thrown away.
 *
 * This is a gate on the UI, not a security boundary. Every write the panel
 * makes is permission-checked at the backend and answers 403 or 404 on its
 * own; hiding a button has never protected anything.
 */
export type AdminAccess =
  | "granted"
  | "denied"
  | "signed-out"
  /** The API did not say: too many requests, or a failure on its side. */
  | "busy";

/**
 * Memoised per render pass, never across requests.
 *
 * `cache()` de-duplicates within one React render — the layout and a page
 * underneath it ask once between them — and is thrown away when the request
 * ends. That is the whole intended lifetime: a permission revoked between two
 * page loads has to bite on the second one.
 */
export const adminAccess = cache(async (): Promise<AdminAccess> => {
  const answer = await askMe();

  return answer ? accessFrom(answer) : "signed-out";
});

/** `GET /auth/me`, once per render. Null when there is no session to ask with. */
const askMe = cache(async () => {
  const api = await customerApi();

  if (!api) {
    return null;
  }

  try {
    return await api.GET("/auth/me");
  } catch (error) {
    unstable_rethrow(error);
    console.error("[admin] acesso sem resposta:", error);

    return { data: undefined, response: new Response(null, { status: 503 }) };
  }
});

/** What the account may do, for a screen to offer only that. */
export const panelPermissions = cache(async (): Promise<string[]> => {
  const answer = await askMe();

  return answer?.data?.permissions ?? [];
});

export const panelRole = cache(
  async (): Promise<string | undefined> => (await askMe())?.data?.role,
);

/** The panel screens this account can open, in menu order. */
export const openSections = cache(async (): Promise<SectionHref[]> => {
  const answer = await askMe();

  return sectionsFor(answer?.data?.permissions ?? []);
});

/** The account, when it manages who works here, and null otherwise. */
export const staffManager = cache(async () => {
  const answer = await askMe();
  const me = answer?.data;

  return me?.permissions.includes("staff.manage") ? me : null;
});

/**
 * The question itself, against a client the caller already holds.
 *
 * Split out of `adminAccess` for the login route, which has a fresh access
 * token in hand and no cookie written yet — it records the answer in the
 * session profile so the store header can draw the Back office entry without
 * asking again on every navigation. Same probe, one place, so the two cannot
 * come to disagree about what "has the back office" means.
 */
export async function probeAdminAccess(
  api: ReturnType<typeof apiAs>,
): Promise<AdminAccess> {
  return accessFrom(await api.GET("/auth/me"));
}

function accessFrom({
  data,
  response,
}: {
  data?: components["schemas"]["CurrentUserResponse"];
  response: Response;
}): AdminAccess {
  if (response.ok && data) {
    if (
      data.role === "ADMIN" ||
      data.role === "STAFF" ||
      data.permissions.some(
        (p) =>
          p.startsWith("products.") ||
          p.startsWith("orders.") ||
          p.startsWith("reports.") ||
          p.startsWith("categories.") ||
          p.startsWith("staff.") ||
          p.startsWith("integrations."),
      )
    ) {
      return "granted";
    }
    return "denied";
  }

  // 401 here means the token expired between the proxy's refresh and this
  // render. The browser repairs that on its next call; from the panel's point
  // of view there is no usable session right now.
  if (response.status === 401) {
    return "signed-out";
  }

  return response.status === 429 || response.status >= 500 ? "busy" : "denied";
}

const ACCESS_ERROR: Readonly<Record<Exclude<AdminAccess, "granted">, string>> = {
  "signed-out": "A sessão expirou.",
  denied: "Esta conta não tem acesso ao painel.",
  busy: "O serviço está ocupado.",
};

/** Thrown when a panel screen runs without the permission it needs. */
export class AdminAccessError extends Error {
  readonly access: Exclude<AdminAccess, "granted">;

  constructor(access: Exclude<AdminAccess, "granted">) {
    super(ACCESS_ERROR[access]);
    this.name = "AdminAccessError";
    this.access = access;
  }
}

/**
 * An API client for a screen that has no meaning without back-office rights.
 *
 * The layout has usually decided this already; a page calling it again costs
 * nothing, because `adminAccess` answered once for the whole render.
 *
 * With `section`, an account that cannot open that screen goes to `/admin`,
 * which picks the first one it can.
 */
export async function requireAdminApi(
  section?: SectionHref,
): Promise<ReturnType<typeof apiAs>> {
  const access = await adminAccess();

  if (access !== "granted") {
    throw new AdminAccessError(access);
  }

  if (section && !(await openSections()).includes(section)) {
    redirect("/admin");
  }

  const api = await customerApi();

  if (!api) {
    throw new AdminAccessError("signed-out");
  }

  return api;
}

/**
 * How a panel route handler answers when the backend refuses.
 *
 * Deliberately thin: the backend is the authority on every one of these, and
 * this only names them in pt-BR. A 404 on a privileged read is "gone **or**
 * not yours" by design — copy here must never say "acesso negado", which
 * would confirm the thing the 404 exists to withhold.
 */
export function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}
