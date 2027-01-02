import { expect, test, type Page } from "@playwright/test";

/** What the catalogue screens offer, by what the account may do. */

async function signIn(page: Page, email: string) {
  await page.goto("/entrar?next=/admin/produtos");
  await page.fill("#signin-email", email);
  await page.fill("#signin-password", "correct horse battery staple");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/admin/produtos", {
    timeout: 15_000,
  });
}

test("quem só lê o catálogo vê tudo e não recebe ação nenhuma", async ({ page }) => {
  await signIn(page, "leitura@avesso.test");
  const main = page.getByRole("main");

  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 800 });

    await page.goto("/admin/produtos");
    await expect(main.getByRole("row", { name: /Camiseta Básica/ })).toBeVisible();
    await expect(main.getByRole("link", { name: "Novo produto" })).toHaveCount(0);

    await page.goto("/admin/produtos/prod-moletom-careca-preto");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("Moletom Careca Preto");
    await expect(main.getByText("Moletom de algodão pesado, sem capuz.")).toBeVisible();
    await expect(main.getByText(/329,90/).first()).toBeVisible();
    await expect(main.getByRole("textbox")).toHaveCount(0);
    await expect(main.getByRole("combobox")).toHaveCount(0);
    await expect(main.getByRole("button")).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }

  await page.goto("/admin/categorias");
  await expect(main.getByRole("cell", { name: "Camisetas" }).first()).toBeVisible();
  await expect(main.getByRole("button")).toHaveCount(0);
  await expect(main.getByRole("textbox")).toHaveCount(0);

  await page.goto("/admin/integracoes");
  await expect(main.getByText("Mercado Livre").first()).toBeVisible();
  await expect(main.getByRole("button")).toHaveCount(0);

  await page.goto("/admin/produtos/novo");
  await expect(main.getByText("Esta conta não cadastra peças.")).toBeVisible();
  await expect(main.getByRole("textbox")).toHaveCount(0);

  const refused = await page.request.patch("/api/admin/products/prod-camiseta-basica", {
    data: { name: "Outro nome" },
  });
  expect(refused.status()).toBe(403);
  expect(await refused.json()).toMatchObject({
    error: "Esta conta não tem permissão para esta operação.",
  });
});

test("quem cuida do catálogo recebe as ações dele", async ({ page }) => {
  await signIn(page, "editora@avesso.test");
  const main = page.getByRole("main");

  await expect(main.getByRole("link", { name: "Novo produto" })).toBeVisible();

  await page.goto("/admin/produtos/prod-camiseta-basica");
  for (const name of ["Salvar", "Arquivar", "Adicionar tamanho", "Remover P"]) {
    await expect(main.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(main.getByLabel("Nome", { exact: true })).toHaveValue("Camiseta Básica");

  await page.goto("/admin/categorias");
  await expect(main.getByRole("button", { name: "Criar" })).toBeVisible();
});
