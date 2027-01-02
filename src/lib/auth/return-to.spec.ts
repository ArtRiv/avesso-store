import { describe, expect, it } from "vitest";

import { safeReturnTo } from "./return-to";

const STORE = "https://loja.test";

describe("safeReturnTo", () => {
  it.each([
    "/",
    "/sacola",
    "/catalogo?categoria=camisetas&pagina=2",
    "/pedido/ord-1?pagamento=cancelado",
    "/entrar?next=%2Fcheckout",
    "/catalogo?busca=https://host.test//a",
  ])("keeps %j as it is", (path) => {
    expect(safeReturnTo(path)).toBe(path);
  });

  it.each([
    ["/catalogo/../sacola", "/sacola"],
    ["/a\\b", "/a/b"],
    ["/sacola#resumo", "/sacola"],
  ])("returns %j as the address it resolves to", (raw, path) => {
    expect(safeReturnTo(raw)).toBe(path);
  });

  it.each([
    null,
    undefined,
    "",
    " /sacola",
    "sacola",
    "?a=1",
    "//",
    "//host.test",
    "///host.test",
    "/\\host.test",
    "\\\\host.test",
    "/\t/host.test",
    "/\n/host.test",
    "/\r\n/host.test",
    "\t//host.test",
    "/.//host.test",
    "/..//host.test",
    "/%2e//host.test",
    "/x/..//host.test",
    "/x/%2e%2e//host.test",
    "/x/..\\\\host.test",
    "https://host.test/sacola",
    "https:/host.test",
    "javascript:alert(1)",
    "data:text/html,a",
  ])("answers the home page for %j", (raw) => {
    expect(safeReturnTo(raw)).toBe("/");
  });

  it.each([
    "/%2F/host.test",
    "/%2F%2Fhost.test",
    "/%5Chost.test",
    "/%09/host.test",
    "/%252F%252Fhost.test",
    "/@host.test",
    "/:80/host.test",
  ])("keeps %j on this origin, decoded or not", (raw) => {
    const path = safeReturnTo(raw);

    expect(new URL(path, STORE).origin).toBe(STORE);
    expect(safeReturnTo(path)).toBe(path);
  });
});
