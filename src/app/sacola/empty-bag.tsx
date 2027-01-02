import Link from "next/link";

import { ProductTile } from "@/components/product-tile";
import { Button } from "@/components/ui/button";
import { nullWhenDown } from "@/lib/api/unavailable";
import { countProducts } from "@/lib/catalog";
import { pickFeatured } from "@/lib/featured";

/**
 * Estado vazio da sacola de compras.
 * Exibe contagem de peças disponíveis no catálogo e sugestões de produtos em destaque.
 */
export async function EmptyBag() {
  const [total, featured] = (await nullWhenDown(
    Promise.all([countProducts(), pickFeatured()]),
  )) ?? [null, []];

  return (
    <section className="flex flex-col items-center gap-16 px-6 py-16 text-center md:px-12 lg:p-24">
      <div className="flex flex-col items-center gap-6">
        {/* Focused by BagMain when the last line leaves. */}
        <h1 tabIndex={-1} className="text-h1 outline-none">
          Sua sacola está vazia
        </h1>

        {total === null ? null : (
          <p className="type-meta text-muted">
            {total} {total === 1 ? "peça disponível" : "peças disponíveis"}
          </p>
        )}

        <Button asChild>
          <Link href="/catalogo">Ver o catálogo</Link>
        </Button>
      </div>

      <div className="grid w-full grid-cols-1 gap-x-6 gap-y-12 text-left sm:grid-cols-2 lg:grid-cols-3">
        {featured.map((product) => (
          <ProductTile
            key={product.id}
            slug={product.slug}
            name={product.name}
            priceCents={product.priceCents}
            stockQuantity={product.stockQuantity}
            imageUrls={product.imageUrls}
            sizes="(min-width: 1024px) 30vw, (min-width: 640px) 50vw, 100vw"
            showBadge={false}
          />
        ))}
      </div>
    </section>
  );
}
