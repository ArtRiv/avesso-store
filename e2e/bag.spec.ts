import { test, expect, type Page } from "@playwright/test";

/** The sacola as it empties, against the mock backend. */

/** Signs in and leaves the sacola holding exactly these sizes. */
async function bagWith(page: Page, variantIds: string[]) {
  await page.goto("/entrar?next=/sacola");
  await page.fill("#signin-email", "cliente@avesso.test");
  await page.fill("#signin-password", "correct horse battery staple");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => url.pathname === "/sacola");

  const cart = await (await page.request.get("/api/cart")).json();

  for (const { variantId } of cart.items) {
    await page.request.delete(`/api/cart/items/${variantId}`);
  }

  for (const variantId of variantIds) {
    await page.request.post("/api/cart/items", {
      data: { variantId, quantity: 1 },
    });
  }

  await page.goto("/sacola");
}

async function expectArrivalAtEmptyBag(page: Page) {
  const heading = page.getByRole("heading", {
    level: 1,
    name: "Sua sacola está vazia",
  });

  await expect(heading).toBeFocused();
  await expect(
    page.getByRole("status").filter({ hasText: "Sua sacola está vazia." }),
  ).toHaveCount(1);
}

test("tirar a última peça leva o foco ao título da sacola vazia", async ({
  page,
}) => {
  await bagWith(page, ["var-m"]);
  await page
    .getByRole("button", { name: "Tirar Camiseta Básica, tamanho M, da sacola" })
    .click();

  await expectArrivalAtEmptyBag(page);
});

test("esvaziar a sacola também", async ({ page }) => {
  await bagWith(page, ["var-m", "var-p"]);
  await page.getByRole("button", { name: "Esvaziar sacola" }).click();
  await page.getByRole("button", { name: "Esvaziar", exact: true }).click();

  await expectArrivalAtEmptyBag(page);
});

test("um token que a API recusa é renovado sem a página falhar", async ({
  page,
  request,
}) => {
  await bagWith(page, ["var-m"]);

  await request.post("http://localhost:3099/__expire-tokens");
  await page.reload();

  await expect(page.getByRole("heading", { level: 1, name: "Sua sacola" })).toBeVisible();
  await expect(page).toHaveURL(/\/sacola$/);

  // O mesmo numa navegação feita dentro da loja.
  // Past the moment in which a second refusal asks to sign in.
  await page.context().clearCookies({ name: "av_renewed" });
  await request.post("http://localhost:3099/__expire-tokens");
  await page.getByRole("link", { name: "Ir para o checkout" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Finalizar pedido" })).toBeVisible();
});

test("no limite de unidades, o + para e a linha diz por quê", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await bagWith(page, ["var-m"]);
  await page.request.patch("/api/cart/items/var-m", { data: { quantity: 999 } });
  // Stock well past the limit, so that the limit is what stops the line.
  await request.post("http://localhost:3099/__sell-out", {
    data: { variantId: "var-m", stockQuantity: 5000 },
  });
  await page.reload();

  await expect(page.getByRole("button", { name: "Aumentar a quantidade" })).toBeDisabled();
  await expect(page.getByText("A sacola aceita até 999 unidades de cada tamanho.")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

  await page.request.delete("/api/cart/items/var-m");
});
