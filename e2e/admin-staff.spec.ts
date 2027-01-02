import { expect, test, type Page } from "@playwright/test";

/** `/admin/acesso`, against the mock backend. */

const MOCK = "http://localhost:3099";

async function signIn(page: Page, email: string, next = "/admin/acesso") {
  await page.goto(`/entrar?next=${next}`);
  await page.fill("#signin-email", email);
  await page.fill("#signin-password", "correct horse battery staple");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL((url) => url.pathname === next, { timeout: 15_000 });
}

const card = (page: Page, name: string) => page.getByRole("article", { name });

test.describe("Acesso", () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${MOCK}/__reset-staff`);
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

  test("na lista da equipe, cada mudança aparece no cartão", async ({ page }) => {
    await signIn(page, "dona@avesso.test");
    const joana = card(page, "Joana Lima");

    await joana.getByLabel("Outra permissão").selectOption("orders.cancel");
    const grant = joana.getByRole("button", { name: "Conceder" });
    await grant.press("Enter");
    const remove = joana.getByRole("button", { name: "Remover Cancelar pedidos" });
    await expect(remove).toBeVisible();
    await expect(grant).toBeFocused();

    await remove.click();
    await page.getByRole("dialog").getByRole("button", { name: "Remover permissão" }).click();
    await expect(remove).toHaveCount(0);
    await expect(joana).toBeFocused();

    await joana.getByLabel("Papel").selectOption("admin");
    await joana.getByRole("button", { name: "Trocar papel" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Trocar papel" }).click();
    await expect(joana.getByText("Administração", { exact: true }).first()).toBeVisible();
    await expect(joana.getByText("Do papel (4)")).toBeVisible();
  });

  test("uma permissão que outra pessoa já tirou sai da tela", async ({ page, request }) => {
    await signIn(page, "dona@avesso.test");
    const joana = card(page, "Joana Lima");
    const remove = joana.getByRole("button", { name: "Remover Cadastrar peças" });
    await expect(remove).toBeVisible();

    await request.delete(`${MOCK}/staff/user-joana/permissions/products.create`, {
      headers: { authorization: "Bearer mock-token-user-dona" },
    });
    await remove.click();
    await page.getByRole("dialog").getByRole("button", { name: "Remover permissão" }).click();

    await expect(joana.getByRole("alert")).toContainText("já não está concedida");
    await expect(remove).toHaveCount(0);
  });

  test("uma troca de papel recusada devolve o foco ao botão", async ({ page }) => {
    await signIn(page, "dona@avesso.test");
    const rui = card(page, "Rui Prado");

    await rui.getByLabel("Papel").selectOption("admin");
    const change = rui.getByRole("button", { name: "Trocar papel" });
    await change.press("Enter");
    await page.getByRole("dialog").getByRole("button", { name: "Trocar papel" }).press("Enter");

    await expect(rui.getByRole("alert")).toBeVisible();
    await expect(change).toBeFocused();
  });

  test("esvaziar a última página leva à que sobrou", async ({ page, request }) => {
    await request.post(`${MOCK}/__reset-staff?more=18`);
    await signIn(page, "dona@avesso.test");
    await page.getByRole("link", { name: "Próxima" }).click();
    await expect(page).toHaveURL(/page=2/);

    await page.getByRole("button", { name: "Remover Ver pedidos" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remover permissão" }).click();

    await expect(page).toHaveURL(/page=1/);
    await expect(card(page, "Joana Lima")).toBeVisible();
  });

  for (const { permission, lands, menu } of [
    { permission: "staff.manage", lands: "/admin/acesso", menu: "Acesso" },
    { permission: "integrations.read", lands: "/admin/integracoes", menu: "Integrações" },
  ]) {
    test(`quem só tem ${permission} entra direto em ${menu}`, async ({ page, request }) => {
      await request.post(`${MOCK}/staff/user-ana/permissions`, {
        headers: { authorization: "Bearer mock-token-user-dona" },
        data: { permission },
      });
      await signIn(page, "ana@avesso.test", "/catalogo");

      await page.getByRole("button", { name: "Conta", exact: true }).click();
      await page.getByRole("menuitem", { name: "Back office" }).click();
      await expect(page).toHaveURL(new RegExp(`${lands}$`));

      const rail = page.getByRole("navigation", { name: "Seções do painel" });
      await expect(rail.getByRole("link")).toHaveText([menu]);

      await page.goto("/admin/produtos");
      await expect(page).toHaveURL(new RegExp(`${lands}$`));
      await expect(rail).toBeVisible();
    });
  }

  test("recusa tirar o último acesso e não oferece mudar a própria conta", async ({ page }) => {
    await signIn(page, "dona@avesso.test");
    const dona = card(page, "Dona AVESSO");

    await dona.getByRole("button", { name: "Remover Gerenciar o acesso" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remover permissão" }).click();
    await expect(dona.getByRole("alert")).toContainText("A loja ficaria sem ninguém");

    await expect(dona.getByLabel("Papel")).toHaveCount(0);
    await expect(dona.getByLabel("Outra permissão")).toHaveCount(0);
    await expect(dona).toContainText("Só outra pessoa que gerencia o acesso");
  });
});
