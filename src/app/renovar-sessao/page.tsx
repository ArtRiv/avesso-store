import type { Metadata } from "next";

import { safeReturnTo } from "@/lib/auth/return-to";

import { RenewSession } from "./renew-session";

export const metadata: Metadata = {
  title: "Um instante",
  robots: { index: false, follow: false },
};

/** Where a page sends whoever holds a token the API refuses. */
export default async function RenewSessionPage(
  props: PageProps<"/renovar-sessao">,
) {
  const { next } = await props.searchParams;

  return (
    <RenewSession next={safeReturnTo(typeof next === "string" ? next : null)} />
  );
}
