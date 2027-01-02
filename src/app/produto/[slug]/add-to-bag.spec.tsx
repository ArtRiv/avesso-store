import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { components } from "@/lib/api/schema";

import { AddToBag } from "./add-to-bag";

type Variant = components["schemas"]["ProductVariantResponse"];

const router = { push: vi.fn(), refresh: vi.fn() };

vi.mock("next/navigation", () => ({ useRouter: () => router }));

const fetchMock = vi.fn<typeof fetch>();

function variant(label: string, stockQuantity = 10): Variant {
  return { id: `v-${label}`, label, stockQuantity } as Variant;
}

/** The API answers an addition with the whole bag. */
function bagWith(variantId: string, quantity: number) {
  return new Response(JSON.stringify({ items: [{ variantId, quantity }] }), {
    status: 201,
  });
}

const sizes = [variant("P"), variant("M"), variant("GG", 0)];

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the count on the button", () => {
  it("goes up with each addition, and is announced", async () => {
    fetchMock
      .mockResolvedValueOnce(bagWith("v-M", 1))
      .mockResolvedValueOnce(bagWith("v-M", 2));
    render(<AddToBag variants={sizes} stockQuantity={20} inBag={{}} />);

    await userEvent.click(screen.getByRole("button", { name: "M" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Adicionar à sacola" }),
    );

    const button = await screen.findByRole("button", { name: /^Na sacola \(1\)/ });
    // What it holds is not what it does, so the name carries both.
    expect(button).toHaveAccessibleName("Na sacola (1). Adicionar mais uma");
    expect(button).toHaveFocus();

    await userEvent.click(button);
    expect(
      await screen.findByRole("button", { name: /^Na sacola \(2\)/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "2 unidades do tamanho M na sacola.",
    );
  });

  it("counts the chosen size, starting from what the bag already holds", async () => {
    render(<AddToBag variants={sizes} stockQuantity={20} inBag={{ "v-P": 3 }} />);

    await userEvent.click(screen.getByRole("button", { name: "P" }));
    expect(
      screen.getByRole("button", { name: /^Na sacola \(3\)/ }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "M" }));
    expect(
      screen.getByRole("button", { name: "Adicionar à sacola" }),
    ).toBeInTheDocument();
  });

  it("follows the bag when the page is refreshed with a new one", async () => {
    const cap = [variant("Único")];

    fetchMock.mockResolvedValueOnce(bagWith("v-Único", 1));
    const { rerender } = render(
      <AddToBag variants={cap} stockQuantity={10} inBag={{}} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Adicionar à sacola" }),
    );
    await screen.findByRole("button", { name: /^Na sacola \(1\)/ });

    rerender(
      <AddToBag variants={cap} stockQuantity={10} inBag={{ "v-Único": 4 }} />,
    );
    expect(
      screen.getByRole("button", { name: /^Na sacola \(4\)/ }),
    ).toBeInTheDocument();
  });
});

describe("the size hint", () => {
  const hint = () => screen.getByText("Escolha um tamanho.");

  function renderUnsized() {
    render(<AddToBag variants={sizes} stockQuantity={20} inBag={{}} />);

    return screen.getByRole("button", { name: "Adicionar à sacola" });
  }

  it("describes the button, which still takes focus", async () => {
    const button = renderUnsized();

    expect(button).toHaveAccessibleDescription("Escolha um tamanho.");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(hint()).toHaveAttribute("data-open", "false");

    button.focus();
    await vi.waitFor(() => expect(hint()).toHaveAttribute("data-open", "true"));

    await userEvent.keyboard("{Escape}");
    expect(hint()).toHaveAttribute("data-open", "false");
  });

  it("opens on hover and on a tap, and adds nothing", async () => {
    const button = renderUnsized();

    await userEvent.hover(button);
    expect(hint()).toHaveAttribute("data-open", "true");
    await userEvent.unhover(button);
    expect(hint()).toHaveAttribute("data-open", "false");

    await userEvent.click(button);
    expect(hint()).toHaveAttribute("data-open", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("is gone once a size is chosen", async () => {
    const button = renderUnsized();

    await userEvent.click(screen.getByRole("button", { name: "M" }));
    expect(screen.queryByText("Escolha um tamanho.")).not.toBeInTheDocument();
    expect(button).not.toHaveAccessibleDescription();
  });
});

describe("when the sacola cannot be read", () => {
  const cap = [variant("Único")];

  it("keeps the last count it knew", () => {
    const { rerender } = render(
      <AddToBag variants={cap} stockQuantity={10} inBag={{ "v-Único": 2 }} />,
    );

    rerender(<AddToBag variants={cap} stockQuantity={10} inBag={null} />);

    expect(
      screen.getByRole("button", { name: /^Na sacola \(2\)/ }),
    ).toBeInTheDocument();
  });

  it("still offers to add when it never knew one", () => {
    render(<AddToBag variants={cap} stockQuantity={10} inBag={null} />);

    expect(
      screen.getByRole("button", { name: "Adicionar à sacola" }),
    ).toBeInTheDocument();
  });
});
