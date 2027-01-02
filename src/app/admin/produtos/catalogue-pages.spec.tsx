import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FilterNavigationProvider } from "@/components/filter-navigation";

import NewProductPage from "./novo/page";
import ProductsPage from "./page";

const session = vi.hoisted(() => ({
  requireAdminApi: vi.fn(),
  panelPermissions: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.hoisted(() => {
  process.env.API_URL = "http://api.test";
});
vi.mock("@/lib/admin/session", () => session);
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/produtos",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  session.requireAdminApi.mockResolvedValue({
    GET: (path: string) =>
      Promise.resolve({
        data:
          path === "/products"
            ? { items: [], total: 0, page: 1, perPage: 20 }
            : [],
        response: new Response(),
      }),
  });
});

async function open(
  page: typeof ProductsPage | typeof NewProductPage,
  permissions: string[],
) {
  session.panelPermissions.mockResolvedValue(permissions);
  render(await page({ searchParams: Promise.resolve({}) } as never), {
    wrapper: FilterNavigationProvider,
  });
}

describe("who is offered a new product", () => {
  it.each([
    [["products.read"], 0],
    [["products.read", "products.update", "products.delete"], 0],
    [["products.read", "products.create"], 1],
  ])("the list, with %j", async (permissions, links) => {
    await open(ProductsPage, permissions);

    expect(screen.queryAllByRole("link", { name: "Novo produto" })).toHaveLength(links);
  });

  it("the address typed by hand says the account does not do that", async () => {
    await open(NewProductPage, ["products.read"]);

    expect(screen.getByRole("heading", { name: "Novo produto" })).toBeInTheDocument();
    expect(screen.getByText("Esta conta não cadastra peças.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("the form opens with products.create", async () => {
    await open(NewProductPage, ["products.read", "products.create"]);

    expect(screen.getByRole("button", { name: "Criar produto" })).toBeInTheDocument();
  });
});
