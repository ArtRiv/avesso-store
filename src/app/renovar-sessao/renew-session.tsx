"use client";

import { useEffect } from "react";

import { WaitBar } from "@/components/wait-bar";

/**
 * Loads the refresh route as a document. A redirect from a page does not get
 * there during a navigation inside the store, which only renders pages.
 */
export function RenewSession({ next }: { next: string }) {
  const href = `/api/auth/refresh?next=${encodeURIComponent(next)}`;

  useEffect(() => {
    window.location.replace(href);
  }, [href]);

  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-4 px-6 py-16"
    >
      <h1 className="text-h3">Um instante</h1>
      <WaitBar label="Confirmando sua sessão" />
      <a href={href} className="text-small underline hover:text-rust">
        Continuar
      </a>
    </main>
  );
}
