import "server-only";

import { isIP } from "node:net";

import { unstable_rethrow } from "next/navigation";
import { headers } from "next/headers";

/**
 * Says which visitor a call is for, so the API counts its limits for each
 * customer separately. It believes the address only with the secret.
 */
export async function identifyVisitor(request: Request): Promise<void> {
  const secret = process.env.STOREFRONT_SECRET?.trim() ?? "";

  // Only Vercel's address headers are known to be out of a visitor's reach.
  if (secret.length < 32 || !process.env.VERCEL) {
    return;
  }

  const address = await visitorAddress();

  if (address) {
    request.headers.set("x-storefront-secret", secret);
    request.headers.set("x-storefront-client-ip", address);
  }
}

async function visitorAddress(): Promise<string | null> {
  try {
    const incoming = await headers();
    const address = (
      incoming.get("x-vercel-forwarded-for") ?? incoming.get("x-real-ip")
    )?.trim();

    return address && isIP(address) ? address : null;
  } catch (error) {
    unstable_rethrow(error);

    // No request to read it from.
    return null;
  }
}
