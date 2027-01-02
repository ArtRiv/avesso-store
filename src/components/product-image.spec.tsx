import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PhotoBlock } from "./photo-block";
import { ProductImage } from "./product-image";

const PHOTO = "https://abcd.supabase.co/storage/v1/object/public/p/frente.jpg";
const OTHER = "https://abcd.supabase.co/storage/v1/object/public/p/costas.jpg";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_IMAGE_HOSTS", "abcd.supabase.co");
});

function image(imageUrls: string[] | undefined) {
  return (
    <ProductImage
      slug="camiseta-pesada-preta"
      name="Camiseta Pesada Preta"
      imageUrls={imageUrls}
      sizes="64px"
    />
  );
}

/** The photo is decorative, so no role finds it. */
function photo(container: HTMLElement) {
  return container.querySelector("img");
}

describe("ProductImage", () => {
  it("keeps the colour block when no host is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_IMAGE_HOSTS", undefined);
    const { container } = render(image([PHOTO]));

    expect(photo(container)).toBeNull();
    expect(screen.getByText("Camiseta Pesada Preta")).toBeInTheDocument();
  });

  it("shows the first photo and drops the label", () => {
    const { container } = render(image([PHOTO, OTHER]));

    expect(photo(container)?.getAttribute("src")).toContain(
      encodeURIComponent(PHOTO),
    );
    expect(photo(container)).toHaveAttribute("alt", "");
    expect(screen.queryByText("Camiseta Pesada Preta")).not.toBeInTheDocument();
  });

  it.each([
    ["an empty list", []],
    ["no list", undefined],
    ["a host next/image does not know", ["https://example.com/a.jpg"]],
    ["something that is not a URL", ["camiseta.jpg"]],
  ])("shows the labelled tone block for %s", (_, imageUrls) => {
    const { container } = render(image(imageUrls));

    expect(photo(container)).toBeNull();
    expect(screen.getByText("Camiseta Pesada Preta")).toBeInTheDocument();
  });

  it("goes back to the tone block when the photo fails to load", () => {
    const { container, rerender } = render(image([PHOTO]));

    fireEvent.error(photo(container)!);
    expect(photo(container)).toBeNull();
    expect(screen.getByText("Camiseta Pesada Preta")).toBeInTheDocument();

    // A different photo is a new attempt.
    rerender(image([OTHER]));
    expect(photo(container)).not.toBeNull();
  });

  it("keeps the same box with and without a photo", () => {
    const withPhoto = render(image([PHOTO])).container.firstElementChild;
    const without = render(image([])).container.firstElementChild;

    expect(withPhoto?.className).toBe(without?.className);
  });
});

describe("PhotoBlock", () => {
  it("names the photo when nothing beside it does", () => {
    render(
      <PhotoBlock src={PHOTO} alt="Camiseta, foto 1" sizes="45vw" tone="bone" />,
    );

    expect(screen.getByRole("img", { name: "Camiseta, foto 1" })).toBeVisible();
  });
});
