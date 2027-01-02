import { expect, test, type Page } from "@playwright/test";

/** `/admin/acesso`, against the mock backend. */

async function signIn(page: Page, email: string) {
  await page.goto("/entrar?next=/admin/acesso");
  await page.fill("#signin-email", email);
  await page.fill("#signin-password", "correct horse battery staple");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin\/acesso/, { timeout: 15_000 });
}

const card = (page: Page, name: string) => page.getByRole("article", { name });

test.describe("Acesso", () => {
  test.beforeEach(async ({ request }) => {
    await request.post("http://localhost:3099/__reset-staff");
  });

  test("encontra uma conta, troca o papel, concede e retira", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await signIn(page, "dona@avesso.test");

    await expect(page.getByRole("link", { name: "Acesso" })).toBeVisible();
    await expect(card(page, "Joana Lima")).toContainText("Cadastrar peças");
    await expect(card(page, "ana@avesso.test")).toHaveCount(0);

    await page.getByLabel("E-mail exato da conta").fill("ana@avesso.test");
    await page.getByRole("button", { name: "Buscar" }).click();
    const ana = card(page, "ana@avesso.test");
    await expect(ana).toBeVisible();

    await ana.getByLabel("Papel").selectOption("operator");
    await ana.getByRole("button", { name: "Trocar papel" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Trocar papel" }).click();
    await expect(ana.getByRole("status")).toHaveText("Papel atualizado.");

    await ana.getByLabel("Outra permissão").selectOption("products.create");
    await expect(ana).toContainText("Cria peças e categorias novas.");
    await ana.getByRole("button", { name: "Conceder" }).click();
    await expect(ana.getByRole("status")).toHaveText("Permissão concedida.");

    // By keyboard: open the confirmation, cancel, open again and confirm.
    const remove = ana.getByRole("button", { name: "Remover Cadastrar peças" });
    await remove.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(remove).toBeFocused();
    await remove.press("Enter");
    await page.getByRole("dialog").getByRole("button", { name: "Remover permissão" }).press("Enter");
    await expect(ana.getByRole("status")).toHaveText("Permissão removida.");
    await expect(remove).toHaveCount(0);

    // Nothing on the page scrolls sideways on a phone.
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
  });

  test("sem staff.manage não há menu, tela nem rota", async ({ page }) => {
    await signIn(page, "operador@avesso.test");

    await expect(page.getByText("Esta conta não gerencia o acesso da equipe.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Acesso" })).toHaveCount(0);

    const response = await page.request.get("/api/admin/staff?email=ana%40avesso.test");
    expect(response.status()).toBe(403);
  });

  test("mostra na tela o 403 da API", async ({ page }) => {
    await signIn(page, "dona@avesso.test");
    const rui = card(page, "Rui Prado");

    await rui.getByRole("button", { name: "Remover Arquivar peças" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remover permissão" }).click();

    await expect(rui.getByRole("alert")).toHaveText(
      "Esta conta não gerencia o acesso da equipe.",
    );
  });

  test("recusa tirar o último acesso e trocar o próprio papel", async ({ page }) => {
    await signIn(page, "dona@avesso.test");
    const dona = card(page, "Dona AVESSO");

    await dona.getByRole("button", { name: "Remover Gerenciar o acesso" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remover permissão" }).click();
    await expect(dona.getByRole("alert")).toContainText("A loja ficaria sem ninguém");

    await dona.getByLabel("Papel").selectOption("admin");
    await dona.getByRole("button", { name: "Trocar papel" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Trocar papel" }).click();
    await expect(dona.getByRole("alert")).toContainText("não pode trocar o próprio papel");
  });
});
