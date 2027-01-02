import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { components } from "@/lib/api/schema";

import { ProductEditor } from "./product-editor";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

type Product = components["schemas"]["ProductResponse"];

const category = { id: "c1", name: "Camisetas", slug: "camisetas" };
const size = { isArchived: false, heightCm: null, widthCm: null, lengthCm: null };
const product = {
  id: "p1",
  name: "Camiseta Básica",
  slug: "camiseta-basica",
  description: "Algodão pesado.",
  priceCents: 14990,
  status: "ACTIVE",
  weightGrams: 240,
  stockQuantity: 12,
  imageUrls: ["https://a.test/1.jpg", "https://a.test/2.jpg"],
  categories: [category],
  createdAt: "2026-08-01T12:00:00.000Z",
  updatedAt: "2026-08-01T12:00:00.000Z",
  variants: [
    { id: "v1", label: "P", stockQuantity: 12, ...size },
    { id: "v2", label: "M", stockQuantity: 0, ...size, isArchived: true },
  ],
} as unknown as Product;

function open(...permissions: string[]) {
  render(
    <ProductEditor
      product={product}
      categories={[category, { id: "c2", name: "Bonés", slug: "bones" }] as never}
      permissions={["products.read", ...permissions]}
    />,
  );
}

const buttons = () =>
  screen
    .queryAllByRole("button")
    .map((button) => button.getAttribute("aria-label") ?? button.textContent);

const fact = (label: string) =>
  screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("what the product page offers", () => {
  it("is only reading without a write permission", () => {
    open();

    expect(buttons()).toEqual([]);
    expect(screen.queryAllByRole("textbox")).toEqual([]);
    expect(screen.queryAllByRole("combobox")).toEqual([]);
    expect(document.querySelector("[draggable=true]")).toBeNull();

    expect(fact("Nome")).toBe("Camiseta Básica");
    expect(fact("Slug")).toBe("camiseta-basica");
    expect(fact("Status")).toBe("Ativo");
    expect(fact("Preço")).toMatch(/149,90/);
    expect(fact("Peso (g)")).toBe("240");
    expect(fact("Descrição")).toBe("Algodão pesado.");
    expect(screen.getByText("https://a.test/2.jpg")).toBeInTheDocument();
    expect(screen.getByText("Camisetas")).toBeInTheDocument();
    expect(screen.queryByText("Bonés")).not.toBeInTheDocument();
    expect(screen.getByText("Estoque de P:").parentElement).toHaveTextContent("12");
  });

  it("edits with products.update, and removes no size", () => {
    open("products.update");

    expect(screen.getByLabelText("Nome")).toHaveValue("Camiseta Básica");
    expect(screen.getByLabelText("Estoque de P")).toHaveValue("12");
    expect(buttons()).toEqual(
      expect.arrayContaining([
        "Arquivar",
        "Salvar",
        "Mover P",
        "Renomear P",
        "Desarquivar M",
        "Adicionar tamanho",
        "Adicionar imagem",
      ]),
    );
    expect(buttons()).not.toContain("Remover P");
  });

  it("only archives and removes with products.delete", () => {
    open("products.delete");

    expect(buttons()).toEqual(["Arquivar", "Remover P"]);
    expect(screen.queryAllByRole("textbox")).toEqual([]);
  });

  it("archives through its own route when the account cannot edit", async () => {
    const fetch = vi.fn(() =>
      Promise.resolve(Response.json({ ...product, status: "ARCHIVED" })),
    );
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("confirm", () => true);
    open("products.delete");

    await userEvent.click(screen.getByRole("button", { name: "Arquivar" }));

    expect(fetch).toHaveBeenCalledWith("/api/admin/products/p1", {
      method: "DELETE",
    });
    expect(
      await within(screen.getByRole("heading", { level: 1 }).parentElement!)
        .findByText("Arquivado"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Arquivar" })).toBeDisabled();
  });

  it("does not suggest a rename to somebody who cannot rename", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json({ reason: "blocked" }, { status: 409 }))),
    );
    open("products.delete");

    await userEvent.click(screen.getByRole("button", { name: "Remover P" }));
    await userEvent.click(screen.getByRole("button", { name: "Remover tamanho" }));

    const dialog = await screen.findByRole("dialog", { name: /não pode ser removido/ });
    expect(within(dialog).getByRole("button", { name: "Arquivar tamanho" })).toBeVisible();
    expect(dialog).not.toHaveTextContent(/renomear/i);
  });
});
