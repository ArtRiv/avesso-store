import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { FilterNavigationProvider } from "@/components/filter-navigation";
import type { components } from "@/lib/api/schema";

import ReportsPage from "./page";

type Revenue = components["schemas"]["RevenueReportResponse"];

const api = vi.hoisted(() => ({ GET: vi.fn() }));
const permissions = vi.hoisted(() => ({ current: [] as string[] }));

vi.mock("server-only", () => ({}));
vi.hoisted(() => {
  process.env.API_URL = "http://api.test";
});

vi.mock("@/lib/admin/session", () => ({
  requireAdminApi: () => Promise.resolve(api),
  panelPermissions: () => Promise.resolve(permissions.current),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/relatorios",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const noTotals = {
  revenueCents: 0,
  itemsSubtotalCents: 0,
  shippingCents: 0,
  orderCount: 0,
};

/** The screen, with this as the revenue report and, unless given, no sales. */
async function open(
  report: Pick<Revenue, "buckets" | "totals">,
  sales: unknown[] = [],
) {
  api.GET.mockImplementation((path: string) => {
    const data =
      path === "/reports/revenue"
        ? {
            from: "2026-12-01T00:00:00.000Z",
            to: "2026-12-31T00:00:00.000Z",
            granularity: "week",
            timeZone: "America/Sao_Paulo",
            ...report,
          }
        : path === "/reports/carts"
          ? { unitCount: 0, lineCount: 0, cartCount: 0 }
          : {
              items: path === "/reports/product-sales" ? sales : [],
              total: 0,
              page: 1,
              perPage: 6,
            };

    return Promise.resolve({ data, response: new Response() });
  });

  render(await ReportsPage({ searchParams: Promise.resolve({}) } as never), {
    wrapper: FilterNavigationProvider,
  });
}

const figures = () =>
  within(screen.getByRole("group", { name: "Totais do período" }))
    .getAllByRole("term")
    .map((term) => [
      term.textContent,
      term.nextElementSibling?.textContent?.replace(/\s/g, " "),
    ]);

describe("the totals of the reports screen", () => {
  it("shows the four figures the API sends", async () => {
    await open({
      buckets: [{ periodStart: "2026-12-07", ...noTotals }],
      // Not the sum of the bucket above: the screen adds nothing up.
      totals: {
        revenueCents: 59920,
        itemsSubtotalCents: 55930,
        shippingCents: 3990,
        orderCount: 4,
      },
    });

    expect(figures()).toEqual([
      ["Receita", "R$ 599,20"],
      ["Itens", "R$ 559,30"],
      ["Frete", "R$ 39,90"],
      ["Pedidos", "4"],
    ]);
  });

  it("shows zeros for a window without sales", async () => {
    await open({ buckets: [], totals: noTotals });

    expect(figures().map(([, value]) => value)).toEqual([
      "R$ 0,00",
      "R$ 0,00",
      "R$ 0,00",
      "0",
    ]);
    expect(screen.getByText("A janela não cobre nenhum período.")).toBeInTheDocument();
  });
});

describe("the pieces named in a report", () => {
  const sold = {
    productId: "p1",
    name: "Camiseta Básica",
    unitsSold: 2,
    itemsRevenueCents: 29980,
    orderCount: 2,
  };

  it.each([
    [["reports.read"], 0],
    [["reports.read", "products.read"], 1],
  ])("lead to the product page with %j", async (held, links) => {
    permissions.current = held;
    await open({ buckets: [], totals: noTotals }, [sold]);

    expect(screen.getByText("Camiseta Básica")).toBeInTheDocument();
    expect(screen.queryAllByRole("link", { name: "Camiseta Básica" })).toHaveLength(links);
  });
});
