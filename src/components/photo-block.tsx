"use client";

import Image from "next/image";
import { useState } from "react";

import { ToneBlock } from "@/components/tone-block";
import { isAllowedImageUrl } from "@/lib/image-hosts";
import type { Tone } from "@/lib/product-tone";

/**
 * A photo inside the tone block it replaces.
 *
 * The block never goes away: it holds the box at its ratio before the photo
 * arrives, so nothing moves, and it is what remains when there is no photo,
 * when the host is not on the list, or when the file fails to load. Only the
 * label comes and goes (docs/design-system.md §4).
 */
export function PhotoBlock({
  src,
  alt,
  sizes,
  preload,
  tone,
  label,
  aspect,
  className,
}: {
  src?: string;
  /** Empty when the piece's name is already written beside the photo. */
  alt: string;
  /** The width the block is drawn at, for picking the file to download. */
  sizes: string;
  /** For the one photo that is the page's largest element. */
  preload?: boolean;
  tone: Tone;
  label?: string;
  aspect?: string;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const photo =
    src && src !== failedSrc && isAllowedImageUrl(src) ? src : null;

  return (
    <ToneBlock
      tone={tone}
      label={photo ? undefined : label}
      aspect={aspect}
      className={className}
    >
      {photo ? (
        <Image
          src={photo}
          alt={alt}
          fill
          sizes={sizes}
          preload={preload}
          onError={() => setFailedSrc(photo)}
          className="object-cover"
        />
      ) : null}
    </ToneBlock>
  );
}
