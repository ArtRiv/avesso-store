import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CategoriesView } from "./categories-view";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const camisas = { id: "c1", name: "Camisas", slug: "camisas", description: null };

function offered(permissions: string[], categories = [camisas]) {
  render(
    <CategoriesView
      categories={categories as never}
      counts={{ c1: 3 }}
      permissions={["products.read", ...permissions]}
    />,
  );

  return screen
    .queryAllByRole("button")
    .map((button) => button.getAttribute("aria-label") ?? button.textContent);
}

describe("what the category screen offers", () => {
  it.each([
    [[], []],
    [["products.create"], ["Criar"]],
    [["products.update"], ["Renomear Camisas"]],
    [["products.delete"], ["Apagar Camisas"]],
  ])("with %j", (permissions, buttons) => {
    expect(offered(permissions)).toEqual(buttons);
    expect(screen.getByRole("cell", { name: "Camisas" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "3" })).toBeInTheDocument();
  });

  it("has neither an actions column nor a form for a reader", () => {
    offered([]);

    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Nome",
      "Slug",
      "Peças",
    ]);
    expect(screen.queryByText("Nova categoria")).not.toBeInTheDocument();
  });

  it("points at the form only when there is one", () => {
    offered([], []);

    expect(screen.getByText("Nenhuma categoria ainda.")).toBeInTheDocument();
  });
});
