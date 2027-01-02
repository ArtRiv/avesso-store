/**
 * Which hosts a product photo may come from.
 *
 * One list with two readers: `next.config.ts` turns it into
 * `images.remotePatterns`, and the components ask `isAllowedImageUrl` before
 * they hand a URL to `next/image`. They have to agree, because `next/image`
 * throws during render on a host its config does not know, and one URL pasted
 * in the panel would take a whole page down with it.
 *
 * Only the hosts listed in NEXT_PUBLIC_IMAGE_HOSTS, comma-separated, and none
 * without it. On a Supabase host, only the public Storage path. The variable is
 * public because half of the readers run in the browser; it holds names the
 * browser sees in every photo anyway.
 */
type ImagePattern = {
  protocol: "https";
  /** An exact host, or `*.` and a parent, where `*` is exactly one label. */
  hostname: string;
  port: "";
  /** An open-ended path, always finishing in `/**`. */
  pathname: string;
};

const SUPABASE_HOST = /\.supabase\.(co|in)$/;
const SUPABASE_PUBLIC_PATH = "/storage/v1/object/public/**";

const HOSTNAME = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/**
 * Domains where anyone can get a subdomain, so a wildcard over one of them (or
 * under it) would accept anybody's files. Each host there is listed by name.
 */
const SHARED_DOMAINS = [
  "supabase.co",
  "supabase.in",
  "amazonaws.com",
  "cloudfront.net",
  "googleapis.com",
  "googleusercontent.com",
  "appspot.com",
  "web.app",
  "firebaseapp.com",
  "windows.net",
  "azurewebsites.net",
  "azureedge.net",
  "digitaloceanspaces.com",
  "vercel.app",
  "vercel-storage.com",
  "netlify.app",
  "pages.dev",
  "workers.dev",
  "r2.dev",
  "github.io",
  "githubusercontent.com",
  "herokuapp.com",
  "onrender.com",
  "imgix.net",
];

/** `com.br`, `co.uk` and the like, which are nobody's own domain. */
const PUBLIC_SUFFIX = /^(com|net|org|co)\.[a-z]{2}$/;

function isSharedWildcard(host: string): boolean {
  if (!host.startsWith("*.")) {
    return false;
  }

  const parent = host.slice(2);

  return (
    PUBLIC_SUFFIX.test(parent) ||
    SHARED_DOMAINS.some(
      (domain) => parent === domain || parent.endsWith(`.${domain}`),
    )
  );
}

/**
 * Accepts what people actually paste — a bare host, or a whole URL — and drops
 * what is neither. A wildcard is only good as the first label, over a domain of
 * one's own.
 */
function readHost(entry: string): string | null {
  const host = entry
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#].*$/, "");

  return HOSTNAME.test(host) && !isSharedWildcard(host) ? host : null;
}

export function imagePatterns(list: string | undefined): ImagePattern[] {
  const hosts = (list ?? "")
    .split(",")
    .map(readHost)
    .filter((host) => host !== null);

  return [...new Set(hosts)].map(
    (hostname): ImagePattern => ({
      protocol: "https",
      hostname,
      port: "",
      pathname: SUPABASE_HOST.test(hostname) ? SUPABASE_PUBLIC_PATH : "/**",
    }),
  );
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
  list: string | undefined = process.env.NEXT_PUBLIC_IMAGE_HOSTS,
): boolean {
  if (!URL.canParse(src)) {
    return false;
  }

  const url = new URL(src);

  return imagePatterns(list).some((pattern) => matches(pattern, url));
}
