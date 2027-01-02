import { unstable_rethrow } from "next/navigation";

import { ApiError } from "./errors";

/**
 * A read the page can do without: its answer, or null when the API is down.
 *
 * Down means it did not answer in time, could not be reached or failed on its
 * side. A request the API understood and refused is a mistake in this app, so
 * it still throws. Each failure is logged, because the page will look fine.
 */
export async function nullWhenDown<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    // Next signals "render this per request" by throwing; that is not a failure.
    unstable_rethrow(error);

    if (error instanceof ApiError && error.status < 500 && !error.isRateLimited) {
      throw error;
    }

    console.error("[api] leitura sem resposta:", error);

    return null;
  }
}
