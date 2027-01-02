import { test, expect, type Locator, type Page } from "@playwright/test";

/**
 * What a visitor sees of each storefront item, against the mock backend:
 * `Camiseta Básica` has no photo, `Moletom Careca Preto` has three, and
 * `Boné Aba Curva Preto` has one on a host the store does not accept.
 */

/** Stands in for the photo files, which exist nowhere. */
async function servePhotos(page: Page) {
  await page.route("**/_next/image?*", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">
        <rect width="400" height="500" fill="#7d8a83"/>
        <path d="M110 130l60-30h60l60 30 40 90-50 20v170H120V240l-50-20z" fill="#2a2724"/>
      </svg>`,
    }),
  );
}

async function signIn(page: Page, email: string, next: string) {
  await page.goto(`/entrar?next=${next}`);
  await page.fill("#signin-email", email);
  await page.fill("#signin-password", "correct horse battery staple");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => url.pathname === next);
}

async function expectLoaded(image: Locator) {
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
}

async function expectNoSidewaysScroll(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

test.describe("Fotos de produto", () => {
  test("a foto entra no lugar do bloco de cor, no mesmo tamanho", async ({
    page,
  }) => {
    await servePhotos(page);
    await page.goto("/catalogo");

    const tile = (name: string) =>
      page.getByRole("main").getByRole("link", { name });
    const photographed = tile("Moletom Careca Preto").locator("img");

    await expectLoaded(photographed);
    await expect(tile("Camiseta Básica").locator("img")).toHaveCount(0);

    const box = async (name: string) =>
      tile(name).locator("> div").first().boundingBox();
    const withPhoto = await box("Moletom Careca Preto");
    const without = await box("Camiseta Básica");

    expect(withPhoto?.height).toBe(without?.height);
    expect(withPhoto?.width).toBe(without?.width);
  });

  test("uma foto de host não aceito vira bloco de cor, sem derrubar a página", async ({
    page,
  }) => {
    await page.goto("/produto/bone-aba-curva-preto");

    await expect(
      page.getByRole("heading", { level: 1, name: "Boné Aba Curva Preto" }),
    ).toBeVisible();
    await expect(page.getByText("Boné Aba Curva Preto · frente")).toBeVisible();
    await expect(page.getByRole("main").locator("img")).toHaveCount(0);
  });

  test("uma foto que não carrega vira bloco de cor", async ({ page }) => {
    await page.route("**/_next/image?*", (route) =>
      route.fulfill({ status: 404 }),
    );
    await page.goto("/produto/moletom-careca-preto");

    await expect(page.getByText("Moletom Careca Preto · frente")).toBeVisible();
    await expect(page.getByRole("main").locator("img")).toHaveCount(0);
  });

  test("a página da peça empilha três fotos, também no celular", async ({
    page,
  }) => {
    await servePhotos(page);

    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/produto/moletom-careca-preto");

      for (const number of [1, 2, 3]) {
        const photo = page.getByRole("img", {
          name: `Moletom Careca Preto, foto ${number}`,
        });

        await photo.scrollIntoViewIfNeeded();
        await expectLoaded(photo);
      }

      await expectNoSidewaysScroll(page);
    }
  });

  test("a foto acompanha a peça na home, na sacola, no checkout e no painel", async ({
    page,
  }) => {
    await servePhotos(page);
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "Moletom Careca Preto" }).locator("img"),
    ).toHaveCount(1);

    await signIn(page, "operador@avesso.test", "/admin/produtos");
    await expect(
      page.getByRole("row", { name: /Moletom Careca Preto/ }).locator("img"),
    ).toHaveCount(1);
    await page.goto("/admin/pedidos/ord-1001");
    await expect(page.getByRole("main").locator("img")).toHaveCount(1);

    await page.request.post("/api/cart/items", {
      data: { variantId: "var-moletom-p", quantity: 1 },
    });
    await page.goto("/sacola");
    await expect(page.getByRole("main").locator("img")).toHaveCount(1);
    await page.goto("/checkout");
    await expect(page.getByRole("main").locator("img")).toHaveCount(1);

    await page.request.delete("/api/cart/items/var-moletom-p");
  });
});

test.describe("Sacola", () => {
  test("a lixeira tira a última unidade, e esvaziar pede confirmação", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await signIn(page, "cliente@avesso.test", "/sacola");

    for (const [variantId, quantity] of [
      ["var-m", 2],
      ["var-moletom-p", 1],
      ["var-bone", 1],
    ] as const) {
      await page.request.post("/api/cart/items", {
        data: { variantId, quantity },
      });
    }

    await page.reload();
    await expect(page.getByText("4 peças", { exact: true })).toBeVisible();
    await expectNoSidewaysScroll(page);

    // One unit: the trash can. Two: still the minus, until it gets to one.
    await page
      .getByRole("button", { name: "Tirar Boné Aba Curva Preto" })
      .click();
    await expect(page.getByText("3 peças", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Boné Aba Curva Preto" }),
    ).toHaveCount(0);

    await page.getByRole("button", { name: "Diminuir a quantidade" }).click();
    await expect(
      page.getByRole("button", { name: "Tirar Camiseta Básica" }),
    ).toBeFocused();

    // By keyboard: the question opens on the answer that changes nothing.
    await page.getByRole("button", { name: "Esvaziar sacola" }).press("Enter");
    await expect(page.getByText("Tirar as 2 peças da sacola?")).toBeVisible();
    await expect(page.getByRole("button", { name: "Manter" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: "Esvaziar sacola" }),
    ).toBeFocused();

    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Esvaziar", exact: true }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Sua sacola está vazia" }),
    ).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});

test.describe("Página da peça", () => {
  test("o botão diz quantas unidades do tamanho já estão na sacola", async ({
    page,
  }) => {
    await signIn(page, "cliente@avesso.test", "/sacola");
    await page.goto("/produto/camiseta-basica");

    await page.getByRole("button", { name: "M", exact: true }).click();
    await page.getByRole("button", { name: "Adicionar à sacola" }).click();
    await page.getByRole("button", { name: "Na sacola (1)" }).click();
    await expect(page.getByRole("button", { name: "Na sacola (2)" })).toBeVisible();

    // The count is the bag's, not this visit's.
    await page.reload();
    await page.getByRole("button", { name: "M", exact: true }).click();
    await expect(page.getByRole("button", { name: "Na sacola (2)" })).toBeVisible();
    await page.getByRole("button", { name: "P", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Adicionar à sacola" }),
    ).toBeVisible();

    await page.request.delete("/api/cart/items/var-m");
  });

  test("sem tamanho, o botão explica o que falta, sem mover nada", async ({
    page,
  }) => {
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/produto/camiseta-basica");

      const button = page.getByRole("button", { name: "Adicionar à sacola" });
      const hint = page.getByRole("tooltip");

      await expect(button).toHaveAccessibleDescription("Escolha um tamanho.");
      await expect(hint).toBeHidden();
      // Focus would scroll to it on a phone, and that is not what is measured.
      await button.scrollIntoViewIfNeeded();
      const before = await button.boundingBox();

      await button.focus();
      await expect(hint).toBeVisible();
      expect(await button.boundingBox()).toEqual(before);
      await expectNoSidewaysScroll(page);

      // The badge is as wide as its text, not as its column.
      const badge = await page.getByText("Em estoque").boundingBox();
      expect(badge!.width).toBeLessThan(before!.width / 2);
    }
  });
});

/** Holds every filtered page back, so that the wait can be looked at. */
async function slowDown(page: Page, ms: number) {
  await page.route(
    (url) => url.searchParams.has("_rsc"),
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
      await route.continue().catch(() => {});
    },
  );
}

/** How much wider than its longest label a select is, in CSS pixels. */
async function spareWidth(select: Locator) {
  return select.evaluate((element: HTMLSelectElement) => {
    const style = getComputedStyle(element);
    const probe = document.createElement("span");

    probe.style.cssText = "position:absolute;white-space:nowrap";
    probe.style.font = style.font;
    probe.style.letterSpacing = style.letterSpacing;
    probe.style.textTransform = style.textTransform;
    document.body.append(probe);

    const widest = Math.max(
      ...[...element.options].map((option) => {
        probe.textContent = option.label;

        return probe.getBoundingClientRect().width;
      }),
    );

    probe.remove();

    return element.clientWidth - parseFloat(style.paddingRight) - widest;
  });
}

test.describe("Busca e ordenação", () => {
  test("a busca do catálogo acontece sozinha e não atropela a digitação", async ({
    page,
  }) => {
    await page.goto("/catalogo");
    await slowDown(page, 600);

    const field = page.getByRole("searchbox", { name: "Buscar por nome" });

    await field.pressSequentially("camis", { delay: 30 });
    await expect(page).toHaveURL(/busca=camis$/);
    await expect(field).toBeFocused();
    await expect(page.getByRole("status").first()).toHaveText("1 peça");

    // In the middle of the word, and while the previous answer is on its way.
    await field.press("Home");
    await field.press("ArrowRight");
    await field.pressSequentially("X");
    await page.waitForTimeout(450);
    await field.press("Backspace");
    await field.press("ArrowRight");
    await field.pressSequentially("Y");
    await expect(page).toHaveURL(/busca=caYmis$/);
    await expect(field).toHaveValue("caYmis");
    await expect(field).toBeFocused();
    expect(
      await field.evaluate((input: HTMLInputElement) => input.selectionStart),
    ).toBe(3);

    // One step back leaves the search, and the field goes with the address.
    await page.goBack();
    await expect(page).toHaveURL(/\/catalogo$/);
    await expect(field).toHaveValue("");
  });

  test("uma ordenação logo depois da busca mantém as duas", async ({ page }) => {
    await page.goto("/catalogo");
    await slowDown(page, 600);

    const sort = page.getByRole("combobox", { name: "Ordenar" });

    await page.getByRole("searchbox").fill("preto");
    await page.waitForTimeout(450);
    await sort.selectOption("menor-preco");
    // The choice shows before the page that answers it.
    await expect(sort).toHaveValue("menor-preco", { timeout: 300 });

    await expect(page).toHaveURL(/busca=preto&ordem=menor-preco$/);
    await expect(
      page.getByRole("main").getByRole("link", { name: /Preto/ }).first(),
    ).toContainText("Boné Aba Curva Preto");
  });

  test("os seletores cabem o rótulo inteiro, na loja e no painel", async ({
    page,
  }) => {
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/catalogo");
      expect(
        await spareWidth(page.getByRole("combobox", { name: "Ordenar" })),
      ).toBeGreaterThan(8);
      await expectNoSidewaysScroll(page);
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await signIn(page, "operador@avesso.test", "/admin/produtos");

    for (const name of ["Categoria", "Status", "Ordem"]) {
      expect(
        await spareWidth(page.getByRole("combobox", { name })),
      ).toBeGreaterThan(8);
    }

    const field = page.getByRole("searchbox", { name: "Buscar por nome" });

    await field.pressSequentially("moletom", { delay: 30 });
    await expect(page).toHaveURL(/q=moletom$/);
    await expect(page.getByRole("row")).toHaveCount(2);
    await expect(field).toBeFocused();
  });
});

test.describe("Espera na troca de filtro", () => {
  const bar = (page: Page) => page.getByRole("progressbar");

  /** The bar shows while the page is on its way, moves nothing, and leaves. */
  async function expectWait(page: Page, trigger: () => Promise<unknown>) {
    const title = page.getByRole("heading", { level: 1 });
    const before = await title.boundingBox();

    await trigger();
    await expect(bar(page)).toBeVisible();
    expect(await title.boundingBox()).toEqual(before);
    await expect(bar(page)).toHaveCount(0);
  }

  test("no catálogo, para link, seletor e busca", async ({ page }) => {
    await page.goto("/catalogo");
    await slowDown(page, 700);

    const category = page
      .getByRole("main")
      .getByRole("link", { name: /^Moletons/ });

    await expectWait(page, () => category.click());
    await expect(page).toHaveURL(/categoria=moletons/);
    await expect(category).toHaveAttribute("aria-current", "true");

    await expectWait(page, () =>
      page.getByRole("combobox", { name: "Ordenar" }).selectOption("nome"),
    );
    await expectWait(page, () => page.getByRole("searchbox").fill("careca"));
    await expect(page).toHaveURL(
      "/catalogo?categoria=moletons&busca=careca&ordem=nome",
    );
  });

  test("com movimento reduzido, a barra fica cheia e parada", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/catalogo");
    await slowDown(page, 700);
    await page.getByRole("combobox", { name: "Ordenar" }).selectOption("nome");

    const fill = bar(page).locator("> div");

    await expect(fill).toHaveCSS("animation-name", "none");
    expect((await fill.boundingBox())?.width).toBe(
      (await bar(page).boundingBox())?.width,
    );
  });

  test("no painel, em produtos, pedidos e relatórios", async ({ page }) => {
    await signIn(page, "operador@avesso.test", "/admin/produtos");
    await slowDown(page, 700);
    await expectWait(page, () =>
      page.getByRole("combobox", { name: "Status" }).selectOption("DRAFT"),
    );

    await page.goto("/admin/pedidos");
    await expectWait(page, () =>
      page.getByRole("link", { name: /^Cancelado/ }).click(),
    );
    await expectWait(page, () =>
      page.getByLabel("Buscar por número ou cliente").fill("ana"),
    );
    await expect(page).toHaveURL("/admin/pedidos?status=CANCELLED&search=ana");

    await page.goto("/admin/relatorios");
    await expectWait(page, () =>
      page.getByRole("link", { name: "12 semanas" }).click(),
    );
    await expect(page).toHaveURL(/periodo=/);
  });
});

test("a busca do catálogo para em 200 caracteres", async ({ page }) => {
  await page.goto(`/catalogo?busca=${"a".repeat(300)}`);

  const field = page.getByRole("searchbox", { name: "Buscar por nome" });

  await expect(field).toHaveAttribute("maxlength", "200");
  await expect(field).toHaveValue("a".repeat(200));
});

test("um endereço que não existe tem uma página da loja", async ({ page }) => {
  for (const path of ["/nada", "/produto/nao-existe"]) {
    const response = await page.goto(path);

    expect(response?.status(), path).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "Página não encontrada" }),
    ).toBeVisible();
  }

  await page.getByRole("main").getByRole("link", { name: "Ver o catálogo" }).click();
  await page.waitForURL(/\/catalogo/);
});

test("o título da aba diz a tela e leva o nome da loja uma vez", async ({
  page,
}) => {
  for (const [path, title] of [
    ["/catalogo", "Catálogo · AVESSO"],
    ["/catalogo?categoria=camisetas", "Camisetas · AVESSO"],
    ["/produto/camiseta-basica", "Camiseta Básica · AVESSO"],
    ["/entrar", "Entrar · AVESSO"],
    ["/nada", "Página não encontrada · AVESSO"],
  ]) {
    await page.goto(path);
    await expect(page, path).toHaveTitle(title);
  }

  await signIn(page, "dona@avesso.test", "/admin/pedidos");
  await expect(page).toHaveTitle("Pedidos · Back office · AVESSO");
});

test("no celular, os filtros ficam atrás de um botão que diz o que está escolhido", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/catalogo");

  const button = page.getByRole("button", { name: "Filtrar" });
  const camisetas = page
    .getByRole("main")
    .getByRole("link", { name: "Camisetas" });

  await expect(button).toHaveText("FiltrarTodas as peças");
  await expect(camisetas).toBeHidden();

  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await camisetas.click();

  await page.waitForURL(/categoria=camisetas/);
  await expect(button).toHaveText("FiltrarCamisetas");
  await expect(button).toBeFocused();
  await expect(camisetas).toBeHidden();
});

test("entrar com e-mail não confirmado oferece um novo link", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/entrar");
  await page.fill("#signin-email", "novo@avesso.test");
  await page.fill("#signin-password", "correct horse battery staple");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByText("O e-mail ainda não foi confirmado.")).toBeVisible();
  await page.getByRole("button", { name: "Reenviar link" }).click();
  await expect(page.getByText(/o novo link de confirmação chega/)).toBeVisible();
});
