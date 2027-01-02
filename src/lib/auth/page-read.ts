import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ApiError } from "@/lib/api/errors";

import { RENEWED_COOKIE } from "./cookie-names";

/**
 * A page's own read, for when the API refuses the token it was sent: a render
 * cannot set cookies, so the renewal happens in the refresh route, which sends
 * the browser back. A token refused right after one leads to signing in.
 */
export async function readAsCustomer<T>(
  returnTo: string,
  read: () => Promise<T>,
): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof ApiError && error.isUnauthorized)) {
      throw error;
    }

    const renewed = (await cookies()).has(RENEWED_COOKIE);
    const next = encodeURIComponent(returnTo);

    redirect(
      renewed ? `/entrar?next=${next}` : `/renovar-sessao?next=${next}`,
    );
  }
}
