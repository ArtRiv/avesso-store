import "server-only";

import createClient from "openapi-fetch";

import type { paths } from "./schema";
import { ApiError, retryAfterFrom, type ErrorBody } from "./errors";
import { identifyVisitor } from "./visitor";

/**
 * The one typed client, built on the document `pnpm api:types` generates.
 *
 * Server-only, and not by accident: `API_URL` has no NEXT_PUBLIC_ prefix and
 * every call goes through this app, so the browser never learns the API's
 * origin and never holds a token. `import "server-only"` turns a mistaken
 * client-component import into a build error rather than a leak.
 */
const API_URL = process.env.API_URL;

if (!API_URL) {
  throw new Error(
    "API_URL is not set. Copy .env.example to .env.local — it is server-only " +
      "and must never be prefixed NEXT_PUBLIC_.",
  );
}

/**
 * How long a call may take. Every client below has one of these two limits.
 *
 * The backend is on Render's free tier: it sleeps after 15 minutes idle and
 * takes about 55 seconds to wake. Signing in or paying is worth that wait, and
 * PATIENT_MS outlasts it. A page that can show something without the answer
 * uses BRIEF_MS, and its request is still what wakes the API for the next one.
 *
 * Nothing here retries. A write that ran out of time may have been done, so
 * sending it again is the customer's decision — see src/lib/auth/api-response.ts.
 */
export const PATIENT_MS = 75_000;
export const BRIEF_MS = 5_000;

/**
 * For the clients whose calls say who is asking: they talk to `API_URL` and to
 * nothing else. A redirect is an answer the API never gives, so it fails like
 * an API that cannot be reached. `API_URL` has to be the final address.
 */
const redirect = "error";

/** Signing in, creating an account, looking up a CEP: no token, no cache. */
export const publicApi = createClient<paths>({
  baseUrl: API_URL,
  fetch: forVisitor(fetchWithin(PATIENT_MS)),
  redirect,
});

/**
 * The public catalogue, which src/lib/catalog.ts reads through Next's cache.
 * Its answers are shared between visitors, so it never says who is asking.
 */
export const catalogApi = createClient<paths>({
  baseUrl: API_URL,
  fetch: fetchWithin(BRIEF_MS),
});

/**
 * A client carrying one customer's access token.
 *
 * `cache: "no-store"` is a correctness rule, not a performance one: every
 * response reachable through this client belongs to the token that fetched it,
 * and a cached cart or order shared between two visitors is one customer
 * reading another's. The public catalogue is a different client for exactly
 * this reason.
 */
export function apiAs(accessToken: string, limitMs = PATIENT_MS) {
  return createClient<paths>({
    baseUrl: API_URL,
    fetch: forVisitor(fetchWithin(limitMs)),
    cache: "no-store",
    redirect,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

/** For the clients that call on behalf of whoever sent this request. */
function forVisitor(send: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    await identifyVisitor(request);

    return send(request);
  };
}

/**
 * `fetch`, ended after `limitMs` whatever it does with the signal.
 *
 * The signal is what closes the connection, and alone it is not enough: once
 * Next has wrapped the request again, Node sometimes misses the abort and the
 * call hangs for minutes. `pnpm test:outage` sees that within a few requests.
 * So the same timer also rejects here, and the caller always gets an answer.
 */
function fetchWithin(limitMs: number) {
  return (request: Request): Promise<Response> => {
    const controller = new AbortController();
    const limit = new Promise<never>((_, reject) => {
      setTimeout(() => {
        const reason = new DOMException(
          `No answer in ${limitMs} ms`,
          "TimeoutError",
        );

        controller.abort(reason);
        reject(reason);
      }, limitMs).unref();
    });

    // openapi-fetch leaves the cache settings on the request, and Next only
    // looks for them in the options when there are any. Without this line the
    // catalogue is not cached at all.
    const { next } = request as { next?: NextFetchRequestConfig };

    return Promise.race([
      fetch(request, { signal: controller.signal, next }),
      limit,
    ]);
  };
}

type FetchResult<T> =
  | { data: T; error?: never; response: Response }
  | { data?: never; error: unknown; response: Response };

/**
 * openapi-fetch answers with `{ data, error }` rather than throwing. These two
 * turn a failure into an ApiError so a screen can branch on 409 or 429 instead
 * of on an untyped body — see src/lib/api/errors.ts.
 */
export function unwrap<T>(result: FetchResult<T>): NonNullable<T> {
  assertOk(result);

  // openapi-fetch types `data` as optional across the whole result union, so
  // the inferred T carries an `undefined` that a successful response with a
  // body never actually has. Use `assertOk` for the 204 routes, where the
  // absence is real.
  return result.data as NonNullable<T>;
}

/** For the routes that answer 204 and carry no body at all. */
export function assertOk<T>(result: FetchResult<T>): void {
  if (result.response.ok && result.error === undefined) {
    return;
  }

  throw new ApiError(
    result.response.status,
    asErrorBody(result.error),
    retryAfterFrom(result.response.headers),
  );
}

function asErrorBody(error: unknown): ErrorBody | null {
  if (typeof error !== "object" || error === null) {
    return null;
  }

  const candidate = error as Partial<ErrorBody>;

  return typeof candidate.statusCode === "number" ? (error as ErrorBody) : null;
}
