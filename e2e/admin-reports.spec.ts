import { expect, test, type Page } from "@playwright/test";

/** The totals above the revenue chart, on a phone. */

async function openReports(page: Page, query = "") {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/entrar?next=/admin/relatorios");
  await page.fill("#signin-email", "dona@avesso.test");
  await page.fill("#signin-password", "correct horse battery staple");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => url.pathname === "/admin/relatorios");
  await page.goto(`/admin/relatorios${query}`);

  return page.getByRole("group", { name: "Totais do período" });
}

test("as quatro figuras cabem no celular", async ({ page }) => {
  const totals = await openReports(page);

  await expect(totals.getByRole("term")).toHaveText([
    "Receita",
    "Itens",
    "Frete",
    "Pedidos",
  ]);
  await expect(totals.getByRole("definition")).toHaveText([
    /9\.876\.543,21/,
    /9\.753\.086,42/,
    /123\.456,79/,
    "12345",
  ]);

  // No value runs past its own box into the next one, or out of the screen.
  const spills = await totals.getByRole("definition").evaluateAll((values) =>
    values.filter((value) => {
      const box = value.parentElement!.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(value);
      const drawn = text.getBoundingClientRect();

      return drawn.right > box.right + 0.5 || drawn.right > window.innerWidth;
    }).length,
  );
  expect(spills).toBe(0);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0);
});

test("uma janela sem vendas mostra zeros", async ({ page }) => {
  const totals = await openReports(page, "?from=2019-01-01&to=2019-02-01");

  await expect(totals.getByRole("definition")).toHaveText([
    /R\$\s0,00/,
    /R\$\s0,00/,
    /R\$\s0,00/,
    "0",
  ]);
  await expect(page.getByText(/Nenhuma venda no período/)).toBeVisible();
});
