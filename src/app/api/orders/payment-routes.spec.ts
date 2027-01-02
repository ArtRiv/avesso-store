// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { POST, catalogGet } = vi.hoisted(() => {
  process.env.API_URL = "http://api.test";

  return { POST: vi.fn(), catalogGet: vi.fn() };
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ customerApi: async () => ({ POST }) }));
vi.mock("@/lib/api/client", async (original) => ({
  ...(await original<typeof import("@/lib/api/client")>()),
  catalogApi: { GET: catalogGet },
}));

import { POST as addToCart } from "../cart/items/route";
import { GET as listMethods } from "../payments/methods/route";
import { POST as payOrder } from "./[id]/pay/route";
import { POST as placeOrder } from "./route";

const DOCUMENT = "52998224725";

const request = (body: unknown) =>
  new NextRequest("http://loja.test/api", {
    method: "POST",
    body: JSON.stringify(body),
  });

const ok = (data: unknown) => ({ data, response: new Response(null) });

const refused = (status: number, code?: string, message = "refused") => ({
  error: { statusCode: status, message, error: "x", ...(code ? { code } : {}) },
  response: new Response(null, { status }),
});

const order = {
  shippingAddress: {
    line1: "Rua Aurora, 148",
    city: "São Paulo",
    state: "SP",
    postalCode: "01310-200",
  },
  shippingOptionCode: "padrao",
  quotedShippingCents: 1990,
};

const routes = [
  ["checkout", (body: object) => placeOrder(request({ ...order, ...body }))],
  [
    "pay again",
    (body: object) =>
      payOrder(request(body), { params: Promise.resolve({ id: "o1" }) }),
  ],
] as const;

const sent = () => (POST.mock.calls[0]?.[1] as { body: object }).body;

beforeEach(() => {
  POST.mockReset();
  catalogGet.mockReset();
});

describe.each(routes)("%s", (_, call) => {
  it("passes the method and the bare document, and nothing it does not know", async () => {
    POST.mockResolvedValue(ok({ id: "o1" }));

    await call({
      paymentMethod: "PIX",
      buyerDocument: "529.982.247-25",
      paymentMode: "embedded",
      totalCents: 1,
    });

    expect(sent()).toMatchObject({
      paymentMethod: "PIX",
      buyerDocument: DOCUMENT,
    });
    expect(sent()).not.toHaveProperty("paymentMode");
    expect(sent()).not.toHaveProperty("totalCents");
  });

  it.each([
    { paymentMethod: "BOLETO" },
    { paymentMethod: 1 },
    { paymentMethod: "PIX", buyerDocument: "123" },
    { paymentMethod: "PIX", buyerDocument: { $ne: "" } },
  ])("refuses %j before calling the API", async (body) => {
    const response = await call(body);

    expect(response.status).toBe(400);
    expect(POST).not.toHaveBeenCalled();
  });

  it.each([
    [503, "PAYMENT_METHOD_UNAVAILABLE", /Escolha outra/],
    [400, "BUYER_DOCUMENT_REQUIRED", /Informe o CPF ou CNPJ/],
  ])("hands a %i with %s on with its code", async (status, code, copy) => {
    POST.mockResolvedValue(refused(status, code));

    const response = await call({ paymentMethod: "PIX" });
    const body = (await response.json()) as { error: string; code: string };

    expect(response.status).toBe(status);
    expect(body.code).toBe(code);
    expect(body.error).toMatch(copy);
  });

  it("never repeats the document in an error", async () => {
    POST.mockResolvedValue(refused(400, undefined, `bad ${DOCUMENT}`));

    const response = await call({
      paymentMethod: "PIX",
      buyerDocument: DOCUMENT,
    });
    const text = await response.text();

    expect(text).toMatch(/CPF ou CNPJ/);
    expect(text).not.toContain(DOCUMENT);
  });
});

describe("paying an order that cannot be paid now", () => {
  const pay = async (body: object) => {
    POST.mockResolvedValue({
      error: { statusCode: 409, message: "refused", error: "Conflict", ...body },
      response: new Response(null, { status: 409 }),
    });
    const response = await payOrder(request({ paymentMethod: "PIX" }), {
      params: Promise.resolve({ id: "o1" }),
    });

    expect(response.status).toBe(409);

    return (await response.json()) as Record<string, string>;
  };

  it("says that the money is on its way", async () => {
    const body = await pay({ code: "PAYMENT_AWAITING_CONFIRMATION" });

    expect(body.code).toBe("PAYMENT_AWAITING_CONFIRMATION");
    expect(body.error).toMatch(/já foi feito/);
  });

  it("says that an earlier attempt is still open, and until when", async () => {
    const retryAfter = "2027-01-05T15:30:00.000Z";
    const body = await pay({ code: "PAYMENT_GATEWAY_OFF", retryAfter });

    expect(body).toMatchObject({ code: "PAYMENT_GATEWAY_OFF", retryAfter });
    expect(body.error).toMatch(/ainda pode ser paga/);
  });

  it("leaves out a date it cannot read", async () => {
    const body = await pay({ code: "PAYMENT_GATEWAY_OFF", retryAfter: "soon" });

    expect(body).not.toHaveProperty("retryAfter");
  });

  it("does not guess why without a code", async () => {
    const body = await pay({});

    expect(body.error).toMatch(/situação deste pedido mudou/);
  });
});

describe("GET /api/payments/methods", () => {
  it("leaves out a method this store has no words for", async () => {
    catalogGet.mockResolvedValue(
      ok({ methods: ["PIX", "BOLETO"], requiresBuyerDocument: ["PIX"] }),
    );

    expect(await (await listMethods()).json()).toEqual({
      methods: ["PIX"],
      requiresBuyerDocument: ["PIX"],
    });
  });

  it("says so when the API cannot answer", async () => {
    catalogGet.mockRejectedValue(new TypeError("fetch failed"));

    expect((await listMethods()).status).toBe(502);
  });
});

it("says that the bag is at its limit, not that the size sold out", async () => {
  POST.mockResolvedValue(refused(409));

  const response = await addToCart(request({ variantId: "v1" }));
  const { error } = (await response.json()) as { error: string };

  expect(response.status).toBe(409);
  expect(error).toMatch(/999/);
  expect(error).not.toMatch(/esgot/);
});
