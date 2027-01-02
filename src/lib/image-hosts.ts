/**
 * Which hosts a product photo may come from.
 *
 * One list with two readers: `next.config.ts` turns it into
 * `images.remotePatterns`, and the components ask `isAllowedImageUrl` before
 * they hand a URL to `next/image`. They have to agree, because `next/image`
 * throws during render on a host its config does not know, and one URL pasted
 * in the panel would take a whole page down with it.
 *
 * Supabase Storage is in by default, and only its public path. Anything else
 * is added through NEXT_PUBLIC_IMAGE_HOSTS, a comma-separated list of hosts.
 * The variable is public because half of the readers run in the browser; it
 * holds names the browser sees in every photo anyway.
 */
type ImagePattern = {
  protocol: "https";
  /** An exact host, or `*.` and a parent, where `*` is exactly one label. */
  hostname: string;
  port: "";
  /** An open-ended path, always finishing in `/**`. */
  pathname: string;
};

const SUPABASE_STORAGE: ImagePattern = {
  protocol: "https",
  hostname: "*.supabase.co",
  port: "",
  pathname: "/storage/v1/object/public/**",
};

const HOSTNAME = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/**
 * Accepts what people actually paste — a bare host, or a whole URL — and drops
 * what is neither. A wildcard is only good as the first label, so a stray `*`
 * cannot open the optimizer to the entire internet.
 */
function readHost(entry: string): string | null {
  const host = entry
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#].*$/, "");

  return HOSTNAME.test(host) ? host : null;
}

export function imagePatterns(extraHosts: string | undefined): ImagePattern[] {
  const extra = (extraHosts ?? "")
    .split(",")
    .map(readHost)
    .filter((host) => host !== null);

  return [
    SUPABASE_STORAGE,
    ...[...new Set(extra)].map(
      (hostname): ImagePattern => ({
        protocol: "https",
        hostname,
        port: "",
        pathname: "/**",
      }),
    ),
  ];
}

function matches(pattern: ImagePattern, url: URL): boolean {
  const host = pattern.hostname.startsWith("*.")
    ? url.hostname.replace(/^[^.]+/, "*")
    : url.hostname;

  return (
    url.protocol === `${pattern.protocol}:` &&
    url.port === pattern.port &&
    host === pattern.hostname &&
    url.pathname.startsWith(pattern.pathname.slice(0, -2))
  );
}

export function isAllowedImageUrl(
  src: string,
  extraHosts: string | undefined = process.env.NEXT_PUBLIC_IMAGE_HOSTS,
): boolean {
  if (!URL.canParse(src)) {
    return false;
  }

  const url = new URL(src);

  return imagePatterns(extraHosts).some((pattern) => matches(pattern, url));
}
