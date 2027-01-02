import type { Metadata } from "next";
import Link from "next/link";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Página não encontrada" };

/**
 * An address nobody made, a piece that left the catalogue, or an order that is
 * gone **or** somebody else's. The API does not tell these apart, so neither
 * does the copy.
 */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main
        id="conteudo"
        tabIndex={-1}
        className="flex flex-1 flex-col items-start gap-6 px-6 py-16 md:px-12 lg:px-24"
      >
        <p className="type-meta text-muted">Erro 404</p>
        <div className="flex flex-col gap-3">
          <h1 className="text-h2 md:text-h1">Página não encontrada</h1>
          <p className="text-body max-w-[560px] text-muted">
            O endereço pode ter um erro, ou o que estava aqui saiu do ar.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/catalogo">Ver o catálogo</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/">Ir ao início</Link>
          </Button>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
