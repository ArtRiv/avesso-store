import { expect, it } from "vitest";

import { ordersHref } from "./orders-href";

it.each([
  [{ status: null, search: "" }, "/admin/pedidos"],
  [{ status: "PAID", search: "" }, "/admin/pedidos?status=PAID"],
  [
    { status: "PAID", search: "ana & bia", page: 2 },
    "/admin/pedidos?status=PAID&search=ana+%26+bia&page=2",
  ],
  [{ status: null, search: "x", page: 1 }, "/admin/pedidos?search=x"],
])("%o → %s", (filters, href) => {
  expect(ordersHref(filters)).toBe(href);
});
