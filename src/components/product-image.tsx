import { PhotoBlock } from "@/components/photo-block";
import { toneFor } from "@/lib/product-tone";

/**
 * A piece's image: its first photo, or its tone with the name in the corner
 * when it has none — see PhotoBlock and docs/design-system.md §4.
 *
 * The photo carries no alt text because every place that draws this writes the
 * piece's name right beside it, and a screen reader would say it twice.
 */
export function ProductImage({
  slug,
  name,
  imageUrls,
  sizes,
  aspect,
  className,
  /** Off at thumbnail size — see ToneBlock. */
  showLabel = true,
}: {
  slug: string;
  name: string;
  /** As the API sends it. The first one is the cover. */
  imageUrls: readonly string[] | undefined;
  /** See PhotoBlock. */
  sizes: string;
  aspect?: string;
  className?: string;
  showLabel?: boolean;
}) {
  return (
    <PhotoBlock
      src={imageUrls?.[0]}
      alt=""
      sizes={sizes}
      tone={toneFor(slug)}
      label={showLabel ? name : undefined}
      aspect={aspect}
      className={className}
    />
  );
}
