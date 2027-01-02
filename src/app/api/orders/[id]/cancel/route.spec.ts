// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { POST, customerApi } = vi.hoisted(() => {
  process.env.API_URL = "http://api.test";

  return { POST: vi.fn(), customerApi: vi.fn() };
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ customerApi }));

import { POST as cancelOrder } from "./route";

const cancel = () =>
  cancelOrder(
    new NextRequest("http://loja.test/api/orders/o1/cancel", { method: "POST" }),
    { params: Promise.resolve({ id: "o1" }) },
  );

const refused = (status: number, code?: string) => ({
  error: { statusCode: status, message: "refused", error: "x", ...(code ? { code } : {}) },
  response: new Response(null, { status }),
});

beforeEach(() => {
  POST.mockReset();
  customerApi.mockReset().mockResolvedValue({ POST });
});

describe("POST /api/orders/[id]/cancel", () => {
  it("cancels that order and answers with it", async () => {
    const order = { id: "o1", status: "CANCELLED" };
    POST.mockResolvedValue({ data: order, response: new Response(null) });

    const response = await cancel();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(order);
    expect(POST).toHaveBeenCalledExactlyOnceWith("/orders/{id}/cancel", {
      params: { path: { id: "o1" } },
    });
  });

  it("answers 401 without a token, and calls nothing", async () => {
    customerApi.mockResolvedValue(null);

    const response = await cancel();

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Sessão expirada." });
    expect(POST).not.toHaveBeenCalled();
  });

  it.each([
    [401, "Sessão expirada."],
    [403, "Esta conta não pode cancelar este pedido."],
    [404, "Pedido não encontrado."],
    [
      409,
      "Este pedido não pode mais ser cancelado. Recarregue a página para conferir.",
    ],
  ])("says in its own words why the API answered %i", async (status, error) => {
    POST.mockResolvedValue(refused(status));

    const response = await cancel();

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error });
  });

  it("hands on the code of a payment that is being confirmed", async () => {
    POST.mockResolvedValue(refused(409, "PAYMENT_AWAITING_CONFIRMATION"));

    const response = await cancel();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      code: "PAYMENT_AWAITING_CONFIRMATION",
      error: expect.stringMatching(/^O pagamento já foi feito/) as string,
    });
  });

  it("sends the customer to look at the order after a timeout", async () => {
    POST.mockRejectedValue(new DOMException("No answer", "TimeoutError"));

    const response = await cancel();

    expect(response.status).toBe(504);
    expect(await response.json()).toEqual({
      error: expect.stringMatching(/confira se o pedido foi cancelado/) as string,
    });
  });
});
