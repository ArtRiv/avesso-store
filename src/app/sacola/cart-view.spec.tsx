import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { components } from "@/lib/api/schema";

import { CartView } from "./cart-view";

type Cart = components["schemas"]["CartResponse"];
type CartItem = components["schemas"]["CartItemResponse"];

const router = { push: vi.fn(), refresh: vi.fn() };

vi.mock("next/navigation", () => ({ useRouter: () => router }));

function line(id: string, name: string, quantity: number): CartItem {
  return {
    variantId: id,
    quantity,
    product: {
      id: `produto-${id}`,
      name,
      slug: id,
      priceCents: 10000,
      status: "ACTIVE",
      weightGrams: null,
    },
    variant: { id, label: "M", position: 1, stockQuantity: 10 },
  };
}

function cartOf(...items: CartItem[]): Cart {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return { items, itemCount, itemsSubtotalCents: itemCount * 10000 };
}

const camiseta = line("v-camiseta", "Camiseta", 1);
const moletom = line("v-moletom", "Moletom", 2);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

const fetchMock = vi.fn<typeof fetch>();

/** What was sent, as `VERB variantId`. */
function requests() {
  return fetchMock.mock.calls.map(
    ([url, init]) => `${init?.method} ${String(url).split("/").pop()}`,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the stepper", () => {
  it("removes the line from the minus position when there is one left", async () => {
    fetchMock.mockResolvedValueOnce(json(cartOf(moletom)));
    render(<CartView initialCart={cartOf(camiseta, moletom)} photos={{}} />);

    // Only the line with a single unit trades the minus for the trash can.
    expect(
      screen.getAllByRole("button", { name: "Diminuir a quantidade" }),
    ).toHaveLength(1);

    await userEvent.click(
      screen.getByRole("button", { name: "Tirar Camiseta, tamanho M, da sacola" }),
    );

    expect(requests()).toEqual(["DELETE v-camiseta"]);
    expect(screen.queryByText("Camiseta")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Camiseta, tamanho M, saiu da sacola.",
    );
    // The button that had focus is gone, so focus goes somewhere that is not.
    expect(screen.getByRole("heading", { name: "Sua sacola" })).toHaveFocus();
  });

  it("only lowers the quantity while there are two or more", async () => {
    fetchMock.mockResolvedValueOnce(
      json(cartOf({ ...moletom, quantity: 1 })),
    );
    render(<CartView initialCart={cartOf(moletom)} photos={{}} />);

    const minus = screen.getByRole("button", { name: "Diminuir a quantidade" });
    await userEvent.click(minus);

    expect(requests()).toEqual(["PATCH v-moletom"]);
    // Same button, new job, and the keyboard is still on it.
    expect(minus).toHaveAccessibleName("Tirar Moletom, tamanho M, da sacola");
    expect(minus).toHaveFocus();
  });
});

describe("Esvaziar sacola", () => {
  async function ask() {
    await userEvent.click(
      screen.getByRole("button", { name: "Esvaziar sacola" }),
    );

    return screen.getByRole("group", {
      name: "Tirar as 3 peças da sacola? Não dá para desfazer.",
    });
  }

  it("asks first, and does nothing when the answer is no", async () => {
    render(<CartView initialCart={cartOf(camiseta, moletom)} photos={{}} />);

    const question = await ask();
    const keep = within(question).getByRole("button", { name: "Manter" });

    // The safe answer is the one under the Enter key.
    expect(keep).toHaveFocus();
    await userEvent.click(keep);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Esvaziar sacola" })).toHaveFocus();

    await ask();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("removes every line, then shows the empty bag", async () => {
    fetchMock
      .mockResolvedValueOnce(json(cartOf(moletom)))
      .mockResolvedValueOnce(json(cartOf()));
    render(<CartView initialCart={cartOf(camiseta, moletom)} photos={{}} />);

    await userEvent.click(
      within(await ask()).getByRole("button", { name: "Esvaziar" }),
    );

    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(requests()).toEqual(["DELETE v-camiseta", "DELETE v-moletom"]);
    expect(screen.getByRole("status")).toHaveTextContent("Sua sacola está vazia.");
  });

  it("does not stop at a line that another tab already removed", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ error: "Não está mais na sacola." }, 404))
      .mockResolvedValueOnce(json(cartOf()));
    render(<CartView initialCart={cartOf(camiseta, moletom)} photos={{}} />);

    await userEvent.click(
      within(await ask()).getByRole("button", { name: "Esvaziar" }),
    );

    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps what could not be removed, and says so", async () => {
    fetchMock
      .mockResolvedValueOnce(json(cartOf(moletom)))
      .mockResolvedValueOnce(json({ error: "Servidor fora do ar." }, 503));
    render(<CartView initialCart={cartOf(camiseta, moletom)} photos={{}} />);

    await userEvent.click(
      within(await ask()).getByRole("button", { name: "Esvaziar" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Servidor fora do ar.",
    );
    expect(screen.queryByText("Camiseta")).not.toBeInTheDocument();
    expect(screen.getByText("Moletom")).toBeInTheDocument();
  });
});
