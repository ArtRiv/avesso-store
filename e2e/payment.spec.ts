import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/** Choosing how to pay, at the checkout and on an unpaid order. */

const MOCK = "http://localhost:3099";
const CPF = "52998224725";

const setPayments = (request: APIRequestContext, data: object = {}) =>
  request.post(`${MOCK}/__payments`, { data });

/** Signed in, one piece in the bag, and a form that lacks only the payment. */
async function openCheckout(page: Page, request: APIRequestContext) {
  await request.delete(`${MOCK}/cart`);
  await request.post(`${MOCK}/cart/items`, { data: { variantId: "var-m", quantity: 1 } });
  await page.goto("/entrar?next=/checkout");
  await page.fill("#signin-email", "cliente@avesso.test");
  await page.fill("#signin-password", "correct horse battery staple");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => url.pathname === "/checkout");

  await page.locator("#checkout-cep").fill("01310-200");
  await expect(page.locator("#checkout-street")).toHaveValue("Rua Aurora");
  await page.locator("#checkout-number").fill("148");
  await expect(page.locator('input[name="shipping-option"]').first()).toBeChecked();
}

const finish = (page: Page) => page.getByRole("button", { name: /Finalizar pedido/ });
const method = (page: Page, name: RegExp) =>
  page.getByRole("group", { name: "Forma de pagamento" }).getByRole("button", { name });
const documentField = (page: Page) => page.getByLabel("CPF ou CNPJ");

/** The body the browser sends to that route when `act` runs. */
async function sentBy(page: Page, path: RegExp, act: () => Promise<void>) {
  const [sent] = await Promise.all([
    page.waitForRequest((r) => r.method() === "POST" && path.test(r.url())),
    act(),
  ]);

  return sent.postDataJSON() as Record<string, unknown>;
}

async function expectNoSidewaysScroll(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
}

test.beforeEach(async ({ request }) => {
  await setPayments(request);
});

test.afterAll(async ({ request }) => {
  await setPayments(request);
});

for (const width of [375, 1280]) {
  test(`PIX com documento, a ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 800 });
    const addresses: string[] = [];
    page.on("request", (r) => addresses.push(r.url()));
    await openCheckout(page, request);

    await expect(method(page, /^PIX/)).toHaveAttribute("aria-pressed", "true");
    await expect(documentField(page)).toHaveValue("");

    await finish(page).click();
    await expect(documentField(page)).toBeFocused();
    await expect(page.getByText("Informe o CPF ou CNPJ.")).toBeVisible();

    await documentField(page).pressSequentially("52998224724");
    await finish(page).click();
    await expect(page.getByText("Este número não é válido.")).toBeVisible();
    await expectNoSidewaysScroll(page);

    await documentField(page).fill(CPF);
    await expect(documentField(page)).toHaveValue("529.982.247-25");
    const sent = await sentBy(page, /\/api\/orders$/, () => finish(page).click());
    expect(sent).toMatchObject({ paymentMethod: "PIX", buyerDocument: CPF });

    await expect(page.getByText("Pagamento via PIX")).toBeVisible({ timeout: 15_000 });
    expect(addresses.filter((url) => url.includes("529"))).toEqual([]);
    expect(
      await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie])),
    ).not.toMatch(/52998224725|529\.982/);
  });

  test(`nenhuma forma de pagamento, a ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 800 });
    await setPayments(request, { methods: [], requiresBuyerDocument: [] });
    await openCheckout(page, request);

    await expect(page.getByText("Nenhuma forma de pagamento está disponível agora.")).toBeVisible();
    await expect(finish(page)).toBeDisabled();
    await expectNoSidewaysScroll(page);

    await setPayments(request);
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(method(page, /^PIX/)).toHaveAttribute("aria-pressed", "true");
    await expect(finish(page)).toBeEnabled();
  });

  test(`pagar de novo com outra forma, a ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 800 });
    await setPayments(request, { gatewayUp: false });
    await openCheckout(page, request);
    await method(page, /^Cartão/).click();
    await finish(page).click();
    await expect(page.getByText("Pagamento pendente")).toBeVisible({ timeout: 15_000 });

    await setPayments(request);
    await expect(method(page, /^Cartão/)).toHaveAttribute("aria-pressed", "true");
    await method(page, /^PIX/).click();
    await documentField(page).pressSequentially("12abc34501de35");
    await expect(documentField(page)).toHaveValue("12.ABC.345/01DE-35");
    await expectNoSidewaysScroll(page);

    const sent = await sentBy(page, /\/pay$/, () =>
      page.getByRole("button", { name: "Pagar pedido" }).click(),
    );
    expect(sent).toEqual({ paymentMethod: "PIX", buyerDocument: "12ABC34501DE35" });
    await expect(page.getByText("Pagamento via PIX")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  });
}

test.describe("a 375px", () => {
  test.use({ viewport: { width: 375, height: 800 } });

  /** On the page of a card order that has an open payment nobody confirmed. */
  async function openWaitingOrder(page: Page, request: APIRequestContext) {
    await page.clock.install();
    await openCheckout(page, request);
    await method(page, /^Cartão/).click();
    await finish(page).click();
    await expect(page.getByText("Confirmando o pagamento").first()).toBeVisible({ timeout: 15_000 });
    await expectNoSidewaysScroll(page);
    // Again until it counts: the wait only starts once the page is hydrated.
    await expect(async () => {
      await page.clock.fastForward(75_000);
      await expect(pay(page)).toBeVisible({ timeout: 1_000 });
    }).toPass();
  }

  const pay = (page: Page) => page.getByRole("button", { name: "Pagar pedido" });

  test("um tamanho que esgotou no checkout", async ({ page, request }) => {
    await openCheckout(page, request);
    await request.post(`${MOCK}/cart/items`, { data: { variantId: "var-moletom-p", quantity: 1 } });
    await page.reload();
    await page.locator("#checkout-cep").fill("01310-200");
    await page.locator("#checkout-number").fill("148");
    await expect(page.locator('input[name="shipping-option"]').first()).toBeChecked();
    await documentField(page).fill(CPF);

    await request.post(`${MOCK}/__sell-out`, { data: { variantId: "var-m" } });
    await finish(page).click();

    await expect(page.getByText("Esgotado")).toBeVisible();
    await expectNoSidewaysScroll(page);
  });

  test("um PIX na tela vira pago sem recarregar", async ({ page, request }) => {
    await openCheckout(page, request);
    await documentField(page).fill(CPF);
    await finish(page).click();
    await expect(page.getByAltText("QR Code PIX")).toBeVisible({ timeout: 15_000 });
    await expectNoSidewaysScroll(page);

    await request.post(`${MOCK}/orders/${page.url().split("/").pop() ?? ""}/mark-paid`, { data: {} });
    await expect(page.getByText(/Entrega estimada/)).toBeVisible({ timeout: 15_000 });
    await expectNoSidewaysScroll(page);
  });

  test("quem fechou a página do cartão paga de outra forma", async ({ page, request }) => {
    await openWaitingOrder(page, request);
    await expectNoSidewaysScroll(page);

    await method(page, /^PIX/).click();
    await documentField(page).fill(CPF);
    await pay(page).click();

    await expect(page.getByAltText("QR Code PIX")).toBeVisible();
    await expectNoSidewaysScroll(page);
  });

  test("uma forma que saiu do ar no pedido", async ({ page, request }) => {
    await openWaitingOrder(page, request);
    await setPayments(request, { methods: ["CREDIT_CARD"], requiresBuyerDocument: [] });
    await method(page, /^PIX/).click();
    await documentField(page).fill(CPF);
    await pay(page).click();

    await expect(page.getByText("Esta forma de pagamento não está mais disponível. Escolha outra.")).toBeVisible();
    await expect(method(page, /^PIX/)).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  });

  test("um pagamento já feito volta a esperar a confirmação", async ({ page, request }) => {
    await openWaitingOrder(page, request);
    await setPayments(request, { session: "paid" });
    await pay(page).click();

    await expect(page.getByText(/O pagamento já foi feito/)).toBeFocused();
    await expect(pay(page)).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  });

  test("uma tentativa em um processador desligado leva ao contato da loja", async ({ page, request }) => {
    await openWaitingOrder(page, request);
    await setPayments(request, { session: "gateway-off", retryAfter: "2027-01-05T15:30:00.000Z" });
    await method(page, /^PIX/).click();
    await documentField(page).fill(CPF);
    await pay(page).click();

    await expect(page.getByText(/Ela ainda pode ser paga/)).toBeFocused();
    await expect(page.getByText(/a partir de 5 de janeiro/)).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /@/ })).toBeVisible();
    await expect(pay(page)).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  });
});

test("cartão segue sem documento", async ({ page, request }) => {
  await openCheckout(page, request);
  await method(page, /^Cartão/).click();
  await expect(documentField(page)).toHaveCount(0);

  const sent = await sentBy(page, /\/api\/orders$/, () => finish(page).click());
  expect(sent.paymentMethod).toBe("CREDIT_CARD");
  expect(sent).not.toHaveProperty("buyerDocument");
  await expect(page).toHaveURL(/\/pedido\/ord-/, { timeout: 15_000 });
});

test("uma forma que saiu do ar pede outra", async ({ page, request }) => {
  await openCheckout(page, request);
  await documentField(page).fill(CPF);
  await setPayments(request, { methods: ["CREDIT_CARD"], requiresBuyerDocument: [] });
  await finish(page).click();

  await expect(page.getByText("Esta forma de pagamento não está mais disponível. Escolha outra.")).toBeVisible();
  await expect(method(page, /^PIX/)).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Forma de pagamento" })).toBeFocused();
  await expect(finish(page)).toBeDisabled();

  await method(page, /^Cartão/).click();
  await finish(page).click();
  await expect(page).toHaveURL(/\/pedido\/ord-/, { timeout: 15_000 });
});

test("a API passa a exigir o documento", async ({ page, request }) => {
  await openCheckout(page, request);
  await method(page, /^Cartão/).click();
  await setPayments(request, { requiresBuyerDocument: ["PIX", "CREDIT_CARD"] });
  await finish(page).click();

  await expect(documentField(page)).toBeFocused();
  await documentField(page).fill(CPF);
  await finish(page).click();
  await expect(page).toHaveURL(/\/pedido\/ord-/, { timeout: 15_000 });
});

test("sem resposta sobre as formas, o checkout abre e oferece tentar de novo", async ({ page, request }) => {
  await setPayments(request, { listed: false });
  await openCheckout(page, request);

  await expect(page.getByText("Não conseguimos carregar as formas de pagamento.")).toBeVisible();
  await expect(finish(page)).toBeDisabled();

  await setPayments(request);
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(method(page, /^PIX/)).toBeVisible();
});

test("o limite de unidades não é anunciado como esgotado", async ({ page, request }) => {
  await openCheckout(page, request);
  await request.patch(`${MOCK}/cart/items/var-m`, { data: { quantity: 999 } });
  await page.goto("/produto/camiseta-basica");
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: /Na sacola \(999\)/ }).click();

  await expect(page.getByText("A sacola aceita até 999 unidades de cada tamanho.")).toBeVisible();
  await request.delete(`${MOCK}/cart`);
});

test.describe("cancelar um pedido sem pagamento, a 375px", () => {
  test.use({ viewport: { width: 375, height: 800 } });

  /** On an order left without a way to pay, with no polling to move it. */
  async function openUnpaidOrder(page: Page, request: APIRequestContext) {
    await page.clock.install();
    await setPayments(request, { gatewayUp: false });
    await openCheckout(page, request);
    await method(page, /^Cartão/).click();
    await finish(page).click();
    await expect(page.getByText("Pagamento pendente")).toBeVisible({ timeout: 15_000 });
  }

  const cancel = (page: Page) => page.getByRole("button", { name: "Cancelar pedido" });
  const confirm = (page: Page) => page.getByRole("button", { name: "Sim, cancelar" });

  test("pergunta antes, e cancela", async ({ page, request }) => {
    await openUnpaidOrder(page, request);

    await cancel(page).click();
    await page.getByRole("button", { name: "Manter pedido" }).click();
    await expect(cancel(page)).toBeFocused();

    await cancel(page).click();
    await expectNoSidewaysScroll(page);
    await confirm(page).click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pedido cancelado");
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await expect(cancel(page)).toHaveCount(0);
    await expectNoSidewaysScroll(page);

    await page.reload();
    await expect(page.getByText(/Se você chegou a pagar/)).toBeVisible();
  });

  test("com o pagamento já feito, volta a esperar a confirmação", async ({ page, request }) => {
    await openCheckout(page, request);
    await documentField(page).fill(CPF);
    await finish(page).click();
    await expect(page.getByAltText("QR Code PIX")).toBeVisible({ timeout: 15_000 });

    await setPayments(request, { session: "paid" });
    await cancel(page).click();
    await confirm(page).click();

    const main = page.getByRole("main");
    await expect(page.getByText(/O pagamento já foi feito/)).toBeFocused();
    await expect(main.getByRole("progressbar", { name: "Confirmando o pagamento" })).toBeVisible();
    await expect(main.getByRole("button")).toHaveCount(0);
    await expect(page.getByAltText("QR Code PIX")).toHaveCount(0);
    await expectNoSidewaysScroll(page);

    await request.post(`${MOCK}/orders/${page.url().split("/").pop() ?? ""}/mark-paid`, { data: {} });
    await expect(page.getByText(/Entrega estimada/)).toBeVisible({ timeout: 15_000 });
  });

  test("pago enquanto isso, diz que não cancelou", async ({ page, request }) => {
    await openUnpaidOrder(page, request);
    await cancel(page).click();

    await request.post(`${MOCK}/orders/${page.url().split("/").pop() ?? ""}/mark-paid`, { data: {} });
    await confirm(page).click();

    await expect(page.getByText(/já foi pago, e por isso não foi cancelado/)).toBeVisible();
    await expect(cancel(page)).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  });
});
