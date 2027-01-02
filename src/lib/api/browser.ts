"use client";

/**
 * The browser's half of the session repair.
 *
 * The proxy keeps page renders supplied with a fresh token, but it only acts
 * on navigations. A fetch fired from a component — adding to the sacola,
 * quoting freight, changing a quantity — can still meet a token that expired
 * seconds ago. This is what answers that: refresh once, retry once, and on a
 * second 401 the session is over.
 *
 * Everything here talks to this app's own routes. It never sees the API's
 * origin and never holds a token; the cookies do all of it, and they are
 * httpOnly.
 */

/**
 * Singleton de refresh em voo.
 *
 * Garante que apenas uma requisição de refresh aconteça por vez: como o
 * refresh token é de uso único, chamadas simultâneas causariam invalidação
 * indevida da sessão do usuário.
 */
let inFlightRefresh: Promise<Response> | null = null;

const NO_CONNECTION = "Não conseguimos falar com o servidor. Tente de novo.";

function refreshOnce(): Promise<Response> {
  inFlightRefresh ??= fetch("/api/auth/refresh", { method: "POST" })
    // A lost connection is an answer too: thrown, it would look to the caller
    // like its own call failing halfway.
    .catch(() => Response.json({ error: NO_CONNECTION }, { status: 503 }))
    .finally(() => {
      inFlightRefresh = null;
    });

  return inFlightRefresh;
}

/** Thrown when the session is over and the customer has to sign in again. */
export class SessionEndedError extends Error {
  constructor() {
    super("A sessão expirou. Entre novamente.");
    this.name = "SessionEndedError";
  }
}

const unrenewed = new WeakSet<Response>();

/**
 * Whether this answer is the refresh's rather than the call's own: the call
 * was turned away before it did anything.
 */
export function renewalFailed(response: Response): boolean {
  return unrenewed.has(response);
}

/**
 * `fetch` against this app's own API routes, with the session repaired around
 * it.
 *
 * `init.body` must be re-readable, which in practice means a string — a
 * ReadableStream body cannot survive the retry. Every call in this store sends
 * JSON, so that holds.
 */
export async function apiFetch(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const first = await fetch(path, init);

  if (first.status !== 401) {
    return first;
  }

  const refreshed = await refreshOnce();

  if (refreshed.status === 401) {
    throw new SessionEndedError();
  }

  // Anything else that is not success says nothing about the session. The
  // caller gets that answer, a copy each since several may be waiting on it.
  if (!refreshed.ok) {
    const answer = refreshed.clone();
    unrenewed.add(answer);

    return answer;
  }

  const second = await fetch(path, init);

  // A 401 that survives a successful refresh is not a stale token. The backend
  // is refusing, and asking again would only spend more single-use tokens.
  if (second.status === 401) {
    throw new SessionEndedError();
  }

  return second;
}

/** The JSON body these routes return when they refuse. */
type ProblemBody = { error?: string; code?: string; retryAfter?: string };

/**
 * What came with a refusal, for the ones whose status alone does not explain
 * them. Empty without a JSON body. Leaves the response readable.
 */
export async function problemDetails(response: Response): Promise<ProblemBody> {
  try {
    return (await response.clone().json()) as ProblemBody;
  } catch {
    return {};
  }
}

/**
 * Reads the message a BFF route sent, falling back to something honest when a
 * response carries no body — a 502 from a cold backend, for instance.
 *
 * A `Retry-After` is folded into the sentence rather than dropped. It only
 * ever rides on a 429, and it is the server saying exactly how long to wait;
 * a screen that showed "muitas tentativas" without the number would leave the
 * customer guessing at the one thing they were told.
 */
export async function problemMessage(response: Response): Promise<string> {
  const message = await bodyMessage(response);
  const seconds = retryAfterSeconds(response);

  return seconds === null
    ? message
    : `${message} Tente de novo em ${String(seconds)} segundos.`;
}

export const GENERIC_FALLBACK =
  "Não foi possível concluir. Tente novamente em instantes.";

async function bodyMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as ProblemBody;

    if (typeof body.error === "string" && body.error.length > 0) {
      return body.error;
    }
  } catch {
    // No body, or not JSON. Fall through.
  }

  if (response.status === 503) {
    return "Serviço temporariamente indisponível. Tente novamente em instantes.";
  }

  if (response.status >= 500) {
    return "Erro no servidor. Tente novamente em instantes.";
  }

  return GENERIC_FALLBACK;
}

/**
 * `Retry-After` is seconds here. The header may also carry an HTTP date by
 * spec, so anything non-numeric is treated as absent — better to say nothing
 * than to print a date as a count of seconds.
 */
function retryAfterSeconds(response: Response): number | null {
  const raw = response.headers.get("retry-after");

  if (!raw) {
    return null;
  }

  const seconds = Number(raw);

  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
}
