import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { ApiError } from "@/lib/api/errors";
import {
  clearSession,
  dropAccessToken,
  noteRenewal,
  pauseRenewal,
  readRefreshToken,
  setSession,
} from "@/lib/auth/cookies";
import { refreshSession } from "@/lib/auth/refresh";
import { safeReturnTo } from "@/lib/auth/return-to";

/**
 * The only route in this app the refresh cookie is sent to — that is what its
 * path scoping buys — and so the only place a session can be renewed.
 *
 * It answers two callers with two shapes, on purpose:
 *
 * GET is the proxy's, and a page's whose token the API refused (see
 * src/lib/auth/page-read.ts). A navigation arrived with no usable token, it
 * was bounced here, and the customer must end up on the page they asked
 * for either way. So GET always redirects, signed in or not.
 *
 * POST is the browser's. A fetch came back 401, so src/lib/api/browser.ts asks
 * for a new token and retries. A redirect would be wrong there — a 307 keeps
 * the method and body, so a failed cart POST would arrive here as a POST — and
 * the caller wants a yes or no, not a page.
 *
 * The session ends only when the API says the refresh token is no good, with a
 * 401. Any other failure says nothing about the token, so the cookies stay.
 */

export async function GET(request: NextRequest) {
  const returnTo = safeReturnTo(request.nextUrl.searchParams.get("next"));

  const renewal = await renew();

  // The page is rendered without a token. Hold the proxy off meanwhile.
  if (!renewal) {
    noteRenewal(await cookies());
  } else if (renewal.status !== 401) {
    const store = await cookies();

    dropAccessToken(store);
    pauseRenewal(store);
  }

  // Whether the renewal worked or not, the customer goes where they were
  // going. A public page renders signed out; a page that needs a session
  // says so on its own terms. Redirecting to a login screen from here would
  // interrupt someone who was only browsing the catalogue.
  return NextResponse.redirect(new URL(returnTo, request.nextUrl.origin));
}

export async function POST() {
  const failure = await renew();

  if (failure) {
    return NextResponse.json(
      { error: failure.error },
      {
        status: failure.status,
        headers: failure.retryAfter
          ? { "retry-after": String(failure.retryAfter) }
          : undefined,
      },
    );
  }

  // No body. The new token is in an httpOnly cookie, and handing a copy to
  // the browser would undo the reason it is in one.
  return new NextResponse(null, { status: 204 });
}

type Failure = { status: number; error: string; retryAfter?: number | null };

const ENDED: Failure = { status: 401, error: "Sessão expirada." };
const NOT_NOW =
  "Não conseguimos renovar sua sessão agora. Tente de novo em instantes.";

/** Null when the session was renewed. */
async function renew(): Promise<Failure | null> {
  const store = await cookies();
  const refreshToken = readRefreshToken(store);

  if (!refreshToken) {
    // The marker may still say there is a session. There is not — clear the
    // whole set so the proxy stops bouncing requests here.
    clearSession(store);

    return ENDED;
  }

  try {
    setSession(store, await refreshSession(refreshToken));

    return null;
  } catch (error) {
    if (error instanceof ApiError && error.isUnauthorized) {
      // Expired, already spent, or revoked as a family. None of them is
      // recoverable by trying again.
      clearSession(store);

      return ENDED;
    }

    console.error("[auth] sessão não renovada:", error);

    if (error instanceof ApiError && error.isRateLimited) {
      return {
        status: 429,
        error: NOT_NOW,
        retryAfter: error.retryAfterSeconds,
      };
    }

    const timedOut = error instanceof Error && error.name === "TimeoutError";

    return { status: timedOut ? 504 : 503, error: NOT_NOW };
  }
}
