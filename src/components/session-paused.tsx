import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";

/**
 * Stands where a signed-in page would be while the session cannot be renewed.
 * Nothing of the customer's is read or shown. `href` is the page itself: a
 * full load of it is what tries again.
 */
export function SessionPaused({ href }: { href: string }) {
  return (
    <>
      <SiteHeader />
      <main
        id="conteudo"
        tabIndex={-1}
        className="flex flex-1 flex-col items-start gap-6 px-6 py-16 md:px-12 lg:px-24"
      >
        <div role="status" className="flex flex-col gap-3">
          <h1 className="text-h2 md:text-h1">Um instante</h1>
          <p className="text-body max-w-[560px] text-muted">
            Não conseguimos confirmar sua sessão agora. Você não precisa entrar
            de novo: tente outra vez em alguns segundos.
          </p>
        </div>

        <Button asChild variant="secondary">
          <a href={href}>Tentar de novo</a>
        </Button>
      </main>
      <SiteFooter />
    </>
  );
}
