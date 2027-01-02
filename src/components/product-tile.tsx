import Link from "next/link";

import { cn } from "@/lib/utils";
import { formatBRL } from "@/lib/format";
import { ProductImage } from "@/components/product-image";
import { ScarcityBadge } from "@/components/badge";

/**
 * The catalogue tile (docs/design-system.md §2). A sold-out piece stays in the
 * grid, its image dimmed and its text in muted — the design keeps it visible
 * rather than filtering it away.
 */
export function ProductTile({
  slug,
  name,
  priceCents,
  stockQuantity,
  imageUrls,
  sizes,
  /** Controla a exibição do badge de escassez/estoque sobre o card. */
  showBadge = true,
}: {
  slug: string;
  name: string;
  priceCents: number;
  stockQuantity: number;
  imageUrls?: readonly string[];
  /** How wide the tile is in its grid — see PhotoBlock. */
  sizes: string;
  showBadge?: boolean;
}) {
  const soldOut = stockQuantity <= 0;

  return (
    <Link
      href={`/produto/${slug}`}
      className={cn(
        "group flex flex-col gap-3",
        "focus-visible:outline-offset-4",
      )}
    >
      <ProductImage
        slug={slug}
        name={name}
        imageUrls={imageUrls}
        sizes={sizes}
        className={soldOut ? "opacity-45 grayscale" : undefined}
      />
      <span
        className={cn("text-body group-hover:text-rust", soldOut && "text-muted")}
      >
        {name}
      </span>
      <span className="flex flex-wrap items-center gap-3">
        <span className={cn("type-price", soldOut && "text-muted")}>
          {formatBRL(priceCents)}
        </span>
        {showBadge ? <ScarcityBadge stockQuantity={stockQuantity} /> : null}
      </span>
    </Link>
  );
}
