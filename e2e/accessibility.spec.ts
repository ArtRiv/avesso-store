import { expect, test, type Page } from "@playwright/test";

/** What a keyboard and a screen reader get from every screen. */

async function signIn(page: Page, email: string) {
  await page.goto("/entrar");
  await page.fill("#signin-email", email);
  await page.fill("#signin-password", "correct horse battery staple");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => url.pathname === "/");
}

/** Whether what has the focus, or the field drawn around it, has an outline. */
function focusIsVisible(page: Page) {
  return page.evaluate(() => {
    const outlined = (element: Element | null | undefined) =>
      Boolean(element) && getComputedStyle(element!).outlineStyle !== "none";
    const focused = document.activeElement;

    return (
      outlined(focused) ||
      outlined(focused?.closest("form")) ||
      outlined(focused?.closest("label, div"))
    );
  });
}

/** Tabs through the first stops of a page, which covers every kind of control. */
async function expectVisibleFocus(page: Page, path: string) {
  await page.goto(path);

  for (let stop = 0; stop < 14; stop += 1) {
    await page.keyboard.press("Tab");

    const name = await page.evaluate(
      () => document.activeElement?.outerHTML.slice(0, 200) ?? "",
    );

    // Past the last stop: the browser, or the development tools.
    if (/^<(body|nextjs-portal)/.test(name)) {
      return;
    }

    expect(await focusIsVisible(page), `${path}: ${name}`).toBe(true);
  }
}

test("o foco do teclado aparece em cada parada", async ({ page }) => {
  for (const path of ["/", "/catalogo", "/produto/camiseta-basica", "/entrar"]) {
    await expectVisibleFocus(page, path);
  }

  await signIn(page, "dona@avesso.test");

  for (const path of ["/minha-conta/pedidos", "/admin/produtos", "/admin/acesso"]) {
    await expectVisibleFocus(page, path);
  }
});

test("o link de pular leva do início da página ao conteúdo", async ({ page }) => {
  await page.goto("/catalogo");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Pular para o conteúdo" }),
  ).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});

test("o cabeçalho se navega no celular e no tablet", async ({ page }) => {
  for (const width of [375, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");

    const header = page.getByRole("banner");

    for (const name of ["Buscar", "Conta", "Sacola"]) {
      await expect(header.getByRole("link", { name })).toBeVisible();
    }

    await header.getByRole("button", { name: "Menu" }).click();
    await page
      .getByRole("dialog", { name: "Menu" })
      .getByRole("link", { name: "Camisetas" })
      .click();
    await page.waitForURL(/categoria=camisetas/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("entrar com erro liga a mensagem aos campos, e trocar de painel leva o foco", async ({
  page,
}) => {
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/problem+json",
      body: JSON.stringify({ status: 401, title: "Unauthorized" }),
    }),
  );
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/entrar");
  await page.fill("#signin-email", "cliente@avesso.test");
  await page.fill("#signin-password", "senha errada");
  await page.getByRole("button", { name: "Entrar" }).click();

  const message = await page.locator("form [role=alert]").innerText();

  await expect(page.getByLabel("Senha")).toHaveAccessibleDescription(message);
  // The password manager finds the pair by these two.
  await expect(page.getByLabel("E-mail")).toHaveAttribute("autocomplete", "username");
  await expect(page.getByLabel("Senha")).toHaveAttribute(
    "autocomplete",
    "current-password",
  );

  await page.getByRole("button", { name: "Esqueci minha senha" }).click();
  await expect(page.getByRole("heading", { name: "Redefinir senha" })).toBeFocused();
});
