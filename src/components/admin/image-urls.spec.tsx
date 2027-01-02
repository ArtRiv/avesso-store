import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ImageUrls } from "./image-urls";

const NOTE = /A loja não aceita fotos deste endereço/;

describe("ImageUrls", () => {
  it("warns about a photo the store will not show", () => {
    render(<ImageUrls urls={["https://example.com/a.jpg"]} onChange={vi.fn()} />);

    expect(screen.getByText(NOTE)).toBeInTheDocument();
  });

  it("stays quiet about a photo the store accepts", () => {
    vi.stubEnv("NEXT_PUBLIC_IMAGE_HOSTS", "abcd.supabase.co");
    render(
      <ImageUrls
        urls={["https://abcd.supabase.co/storage/v1/object/public/p/a.jpg"]}
        onChange={vi.fn()}
      />,
    );

    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });
});
