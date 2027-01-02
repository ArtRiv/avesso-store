/** Stands in for this store's own address, which the answer leaves out. */
const ORIGIN = "https://store.invalid";

/**
 * Reduces a `?next=` parameter to a path on this origin, with its query.
 *
 * The value is read the way a browser reads it, and the answer comes from the
 * result rather than from the text. Anything that is not an absolute path, or
 * that resolves to another origin, becomes the home page. So does a path that
 * starts with "//" once resolved, which on its own names a host.
 */
export function safeReturnTo(raw: string | null | undefined): string {
  if (!raw?.startsWith("/") || !URL.canParse(raw, ORIGIN)) {
    return "/";
  }

  const { origin, pathname, search } = new URL(raw, ORIGIN);

  return origin === ORIGIN && !pathname.startsWith("//")
    ? `${pathname}${search}`
    : "/";
}
