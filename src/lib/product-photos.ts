import { getProduct, type Product } from "@/lib/catalog";

/** Photos by product id. A piece with no entry simply has no photo to show. */
export type ProductPhotos = Readonly<Record<string, readonly string[]>>;

/**
 * The photos of pieces known only by id.
 *
 * Cart and order lines name their product and do not carry its `imageUrls`, so
 * the photo comes from the product itself: one read per piece, through the same
 * short cache the catalogue uses. A photo is decoration on those screens, which
 * is why a read that fails leaves the tone block instead of failing the page.
 */
export async function readPhotos(
  productIds: readonly string[],
  read: (id: string) => Promise<Pick<Product, "imageUrls"> | null> = getProduct,
): Promise<ProductPhotos> {
  const entries = await Promise.all(
    [...new Set(productIds)].map(async (id) => {
      const product = await read(id).catch(() => null);

      return [id, product?.imageUrls ?? []] as const;
    }),
  );

  return Object.fromEntries(entries);
}
