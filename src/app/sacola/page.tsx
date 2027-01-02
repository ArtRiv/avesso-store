import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { unwrap } from "@/lib/api/client";
import { SessionPaused } from "@/components/session-paused";
import { readAsCustomer } from "@/lib/auth/page-read";
import { customerApi, sessionPaused } from "@/lib/auth/session";
import { readPhotos } from "@/lib/product-photos";
import type { components } from "@/lib/api/schema";

import { BagMain } from "./bag-main";
import { CartView } from "./cart-view";
import { EmptyBag } from "./empty-bag";

export const metadata: Metadata = {
  title: "Sacola",
  robots: { index: false, follow: false },
};

type Cart = components["schemas"]["CartResponse"];

/**
 * Página da sacola.
 *
 * Exibe a lista de itens ou o estado vazio quando o carrinho não possui peças.
 * Como não há carrinho de visitante, requer sessão e redireciona visitantes
 * anônimos para o login com retorno para cá.
 */
export default async function BagPage() {
  if (await sessionPaused()) {
    return <SessionPaused href="/sacola" />;
  }

  const cart = await loadCart();
  const photos = await readPhotos(cart.items.map((item) => item.product.id));

  return (
    <>
      <SiteHeader />
      <BagMain empty={cart.items.length === 0}>
        {cart.items.length === 0 ? (
          <EmptyBag />
        ) : (
          <CartView initialCart={cart} photos={photos} />
        )}
      </BagMain>
      <SiteFooter />
    </>
  );
}

/** Kept out of the JSX: a redirect is control flow, not markup. */
async function loadCart(): Promise<Cart> {
  const api = await customerApi();

  if (!api) {
    redirect(`/entrar?next=${encodeURIComponent("/sacola")}`);
  }

  // Falhas na API (502/503) lançam ApiError via unwrap() e são capturadas
  // pelo boundary sacola/error.tsx.
  return readAsCustomer("/sacola", async () => unwrap(await api.GET("/cart")));
}
