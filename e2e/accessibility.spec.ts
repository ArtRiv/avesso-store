import { createRequire } from "node:module";

import { expect, test, type Page } from "@playwright/test";
import type axe from "axe-core";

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

/** The stops of the barest page here, sign-in. Fewer is a page that did not render. */
const MIN_STOPS = 7;

/** Tabs through the first stops of a page, which covers every kind of control. */
async function expectVisibleFocus(page: Page, path: string) {
  await page.goto(path);

  let stops = 0;

  for (; stops < 14; stops += 1) {
    await page.keyboard.press("Tab");

    const name = await page.evaluate(
      () => document.activeElement?.outerHTML.slice(0, 200) ?? "",
    );

    // Past the last stop: the browser, or the development tools.
    if (/^<(body|nextjs-portal)/.test(name)) {
      break;
    }

    expect(await focusIsVisible(page), `${path}: ${name}`).toBe(true);
  }

  expect(stops, `${path}: paradas de foco`).toBeGreaterThanOrEqual(MIN_STOPS);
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

const AXE = createRequire(__filename).resolve("axe-core/axe.min.js");

/**
 * A page to check, the heading that says it is the one that loaded, what else it
 * has to show, and a button to press before checking.
 */
type Screen = [path: string, heading: string, alsoShows?: string, press?: string];

/** Nothing wider than the screen, and nothing axe calls serious. */
async function expectSound(
  page: Page,
  [path, heading, alsoShows, press]: Screen,
  width: number,
) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);

  if (alsoShows) {
    await expect(page.getByText(alsoShows, { exact: true })).toBeVisible();
  }

  if (press) {
    await page.getByRole("button", { name: press }).click();
  }

  await page.addScriptTag({ path: AXE });

  const found = await page.evaluate(async () => {
    const { violations } = await (
      window as unknown as { axe: typeof axe }
    ).axe.run(
      // A sold-out piece is faded on purpose; its name below is not.
      { exclude: [".grayscale", "nextjs-portal"] },
      { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    );

    return {
      overflow:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
      problems: violations
        .filter(({ impact }) => impact === "serious" || impact === "critical")
        .flatMap(({ id, nodes }) => nodes.map((node) => `${id}: ${node.html}`)),
    };
  });

  expect(found, `${path} a ${width}px`).toEqual({ overflow: 0, problems: [] });
}

const WIDTHS = [375, 768, 1280];

test.describe("Nada sobra na largura nem falha no axe", () => {
  // Reduced motion, so that no colour is measured halfway through a fade.
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test.setTimeout(180_000);

  async function expectAllSound(page: Page, screens: Screen[]) {
    for (const screen of screens) {
      for (const width of WIDTHS) {
        await expectSound(page, screen, width);
      }
    }
  }

  test("loja, sem entrar", async ({ page }) => {
    await expectAllSound(page, [
      ["/", "Doze peças. Feitas para durar anos."],
      ["/catalogo", "Catálogo"],
      ["/catalogo?busca=nada", "Catálogo"],
      ["/produto/camiseta-basica", "Camiseta Básica"],
      ["/entrar", "Entrar"],
      ["/criar-conta", "Criar conta"],
      ["/reset-password?token=abc", "Escolha uma senha nova"],
      ["/verify-email", "Não foi possível confirmar"],
      ["/privacidade", "Política de Privacidade"],
      ["/nao-existe", "Página não encontrada"],
    ]);
  });

  test("loja, com a conta", async ({ page }) => {
    await signIn(page, "cliente@avesso.test");

    try {
      const added = await page.request.post("/api/cart/items", {
        data: { variantId: "var-m", quantity: 1 },
      });
      expect(added.status()).toBe(201);

      await expectAllSound(page, [
        ["/sacola", "Sua sacola"],
        ["/checkout", "Finalizar pedido"],
        ["/minha-conta/pedidos", "Meus pedidos"],
        ["/pedido/ord-1001", "Recebemos seu pedido", "Pagamento via PIX"],
        ["/pedido/ord-1001", "Recebemos seu pedido", "Pagamento via PIX", "Cancelar pedido"],
        ["/pedido/ord-0900", "Seu pedido está a caminho", "BR123456789BR"],
      ]);
    } finally {
      await page.request.delete("/api/cart/items/var-m");
    }
  });

  test("painel", async ({ page }) => {
    await signIn(page, "dona@avesso.test");

    await expectAllSound(page, [
      ["/admin/produtos", "Produtos"],
      ["/admin/produtos/novo", "Novo produto"],
      ["/admin/produtos/camiseta-basica", "Camiseta Básica"],
      ["/admin/categorias", "Categorias"],
      ["/admin/pedidos", "Pedidos"],
      ["/admin/pedidos/ord-1001", "#ORD1-001"],
      ["/admin/relatorios", "Relatórios"],
      ["/admin/integracoes", "Integrações & Marketplaces"],
      ["/admin/acesso", "Acesso"],
    ]);
  });

  test("painel, com quem cuida do catálogo", async ({ page }) => {
    await signIn(page, "editora@avesso.test");

    await expectAllSound(page, [
      ["/admin/produtos", "Produtos"],
      ["/admin/produtos/novo", "Novo produto", "Criar produto"],
      ["/admin/produtos/camiseta-basica", "Camiseta Básica", "Salvar"],
      ["/admin/categorias", "Categorias", "Nova categoria"],
    ]);
  });
});
