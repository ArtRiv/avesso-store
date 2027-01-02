/** An address of the orders screen, saying only what differs from the default. */
export function ordersHref({
  status,
  search,
  page = 1,
}: {
  status: string | null;
  search: string;
  page?: number;
}): string {
  const query = new URLSearchParams({
    ...(status ? { status } : {}),
    ...(search ? { search } : {}),
    ...(page > 1 ? { page: String(page) } : {}),
  }).toString();

  return query ? `/admin/pedidos?${query}` : "/admin/pedidos";
}
