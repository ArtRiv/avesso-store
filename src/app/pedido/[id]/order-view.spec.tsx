import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrderView } from "./order-view";
import type { components } from "@/lib/api/schema";
import type { PaymentMethods } from "@/lib/payment";

type Order = components["schemas"]["OrderResponse"];

const mockPixOrder: Order = {
  id: "order-pix-1",
  userId: "user-1",
  buyer: null,
  status: "CREATED",
  itemsSubtotalCents: 10000,
  shippingCents: 1500,
  totalCents: 11500,
  items: [
    {
      productId: "p1",
      productName: "Camiseta Preta",
      variantId: "v1",
      variantLabel: "M",
      unitPriceCents: 10000,
      quantity: 1,
    },
  ],
  shippingLine1: "Avenida Paulista, 1000",
  shippingLine2: null,
  shippingStreet: "Avenida Paulista",
  shippingNumber: "1000",
  shippingComplement: null,
  shippingNeighborhood: "Bela Vista",
  shippingCity: "São Paulo",
  shippingState: "SP",
  shippingPostalCode: "01310-200",
  shippingMethodCode: "padrao",
  shippingMethodName: "Entrega padrão",
  shippingEtaDays: 3,
  trackingCode: null,
  trackingUrl: null,
  paymentUrl: null,
  paymentExpiresAt: null,
  refundedAt: null,
  paidAt: null,
  shippedAt: null,
  deliveredAt: null,
  cancelledAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  paymentMethod: "PIX",
  pixPayload: "00020126360014BR.GOV.BCB.PIX0114TESTE1234567890",
  pixQrCode: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
};

const methods: PaymentMethods = {
  methods: ["PIX", "CREDIT_CARD"],
  requiresBuyerDocument: ["PIX"],
};

describe("paying an order again", () => {
  const unpaid: Order = {
    ...mockPixOrder,
    paymentMethod: "CREDIT_CARD",
    pixPayload: null,
    pixQrCode: null,
  };
  const pay = () => screen.getByRole("button", { name: "Pagar pedido" });

  function answerWith(...answers: Response[]) {
    const fetchMock = vi.fn();
    answers.forEach((answer) => fetchMock.mockResolvedValueOnce(answer));
    global.fetch = fetchMock as unknown as typeof fetch;

    return fetchMock;
  }

  it("starts on the method of the order and can change to PIX", async () => {
    const user = userEvent.setup();
    const fetchMock = answerWith(
      Response.json({ ...mockPixOrder, payment: { mode: "hosted", url: null } }),
    );

    render(<OrderView initialOrder={unpaid} cancelledAtProvider={false} paymentMethods={methods} />);
    expect(screen.getByRole("button", { name: /cartão/i })).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: /pix/i }));
    await user.click(pay());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByLabelText("CPF ou CNPJ")).toHaveFocus();

    await user.type(screen.getByLabelText("CPF ou CNPJ"), "12abc34501de35");
    await user.click(pay());

    expect(await screen.findByText("Pagamento via PIX")).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      paymentMethod: "PIX",
      buyerDocument: "12ABC34501DE35",
    });
  });

  it("can pay again when the browser brings the page back from the gateway", async () => {
    const user = userEvent.setup();
    const leave = vi.spyOn(window, "location", "get").mockReturnValue({
      ...window.location,
      href: "",
    });
    answerWith(
      Response.json({
        ...unpaid,
        payment: { mode: "hosted", url: "https://gateway.test/1" },
      }),
    );

    render(<OrderView initialOrder={unpaid} cancelledAtProvider={false} paymentMethods={methods} />);
    await user.click(pay());
    expect(
      await screen.findByRole("button", { name: "Abrindo o pagamento" }),
    ).toBeDisabled();

    act(() => {
      window.dispatchEvent(
        Object.assign(new Event("pageshow"), { persisted: true }),
      );
    });
    expect(pay()).toBeEnabled();
    leave.mockRestore();
  });

  it("asks for another method when the chosen one is gone", async () => {
    const user = userEvent.setup();
    answerWith(
      Response.json(
        { error: "Escolha outra.", code: "PAYMENT_METHOD_UNAVAILABLE" },
        { status: 503 },
      ),
      Response.json({ methods: ["PIX"], requiresBuyerDocument: ["PIX"] }),
    );

    render(<OrderView initialOrder={unpaid} cancelledAtProvider={false} paymentMethods={methods} />);
    await user.click(pay());

    expect(await screen.findByRole("alert")).toHaveTextContent("Escolha outra.");
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /cartão/i })).toBeNull();
    });
    expect(pay()).toBeDisabled();
  });

  it("says so when no method can be read", () => {
    render(<OrderView initialOrder={unpaid} cancelledAtProvider={false} paymentMethods={null} />);

    expect(screen.getByText(/não conseguimos carregar as formas/i)).toBeInTheDocument();
    expect(pay()).toBeDisabled();
  });
});

describe("waiting for a payment", () => {
  const unpaid: Order = {
    ...mockPixOrder,
    paymentMethod: "CREDIT_CARD",
    pixPayload: null,
    pixQrCode: null,
  };
  const sentToGateway: Order = { ...unpaid, paymentUrl: "https://gateway.test/1" };
  const pay = () => screen.queryByRole("button", { name: "Pagar pedido" });
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  /** The order as each read finds it, and the answer to paying it. */
  const api = { order: unpaid, pay: () => Response.json({}) };

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    api.order = unpaid;
    global.fetch = vi.fn((url: string) =>
      Promise.resolve(url.endsWith("/pay") ? api.pay() : Response.json(api.order)),
    ) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function open(order: Order) {
    api.order = order;
    render(<OrderView initialOrder={order} cancelledAtProvider={false} paymentMethods={methods} />);

    return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  }

  it("notices a PIX issued after it had stopped looking", async () => {
    const user = open(unpaid);
    await pass(75_000);

    api.pay = () => Response.json({ ...mockPixOrder, payment: { mode: "hosted", url: null } });
    await user.click(screen.getByRole("button", { name: /pix/i }));
    await user.type(screen.getByLabelText("CPF ou CNPJ"), "52998224725");
    await user.click(screen.getByRole("button", { name: "Pagar pedido" }));
    expect(await screen.findByText("Pagamento via PIX")).toBeInTheDocument();

    api.order = { ...mockPixOrder, status: "PAID", paidAt: new Date().toISOString() };
    await pass(3_000);

    expect(screen.getByText(/Entrega estimada/)).toBeInTheDocument();
  });

  it("gives a PIX longer than a minute", async () => {
    open(mockPixOrder);
    await pass(4 * 60_000);

    api.order = { ...mockPixOrder, status: "PAID", paidAt: new Date().toISOString() };
    await pass(10_000);

    expect(screen.queryByText("Pagamento via PIX")).toBeNull();
  });

  it("offers to pay a card order once the confirmation takes too long", async () => {
    open(sentToGateway);
    expect(pay()).toBeNull();

    await pass(75_000);

    expect(pay()).toBeEnabled();
    expect(screen.getByRole("button", { name: /cartão/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Nada foi cobrado ainda.")).toBeNull();
  });

  it("goes back to waiting when the provider already has the money", async () => {
    const user = open(sentToGateway);
    await pass(75_000);

    api.pay = () =>
      Response.json(
        { error: "O pagamento já foi feito.", code: "PAYMENT_AWAITING_CONFIRMATION" },
        { status: 409 },
      );
    await user.click(screen.getByRole("button", { name: "Pagar pedido" }));

    const message = await screen.findByText("O pagamento já foi feito.");
    expect(message).toHaveFocus();
    expect(pay()).toBeNull();

    api.order = { ...sentToGateway, status: "PAID", paidAt: new Date().toISOString() };
    await pass(3_000);
    expect(screen.queryByText("O pagamento já foi feito.")).toBeNull();
    expect(screen.getByText(/Entrega estimada/)).toBeInTheDocument();
  });

  describe("back from the gateway, with the page as it was left", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    const restore = () =>
      act(() => {
        window.dispatchEvent(
          Object.assign(new Event("pageshow"), { persisted: true }),
        );
      });

    /** Pays, stays away past the polling limit, and comes back. */
    async function leaveAndReturn(found: Order, cancelled = false) {
      vi.spyOn(window, "location", "get").mockReturnValue({
        ...window.location,
        href: "",
      });
      api.pay = () =>
        Response.json({
          ...unpaid,
          payment: { mode: "hosted", url: "https://gateway.test/1" },
        });
      api.order = unpaid;
      render(
        <OrderView initialOrder={unpaid} cancelledAtProvider={cancelled} paymentMethods={methods} />,
      );
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await user.click(screen.getByRole("button", { name: "Pagar pedido" }));
      await pass(75_000);

      api.order = found;
      restore();
      await pass(0);
    }

    it("shows a payment that arrived meanwhile", async () => {
      await leaveAndReturn({ ...sentToGateway, status: "PAID", paidAt: new Date().toISOString() });

      expect(screen.getByText(/Entrega estimada/)).toBeInTheDocument();
      expect(pay()).toBeNull();
    });

    it.each([
      ["the order had no payment page", false],
      ["the address says the payment was given up", true],
    ])("does not claim nothing was charged when %s", async (_, cancelled) => {
      await leaveAndReturn(unpaid, cancelled);

      expect(screen.queryByText("Nada foi cobrado ainda.")).toBeNull();
      expect(screen.getByText(/Se você já pagou/)).toBeInTheDocument();
    });

    it("keeps looking for the confirmation", async () => {
      await leaveAndReturn(sentToGateway);
      expect(screen.getByText(/costuma levar/)).toBeInTheDocument();

      api.order = { ...sentToGateway, status: "PAID", paidAt: new Date().toISOString() };
      await pass(3_000);

      expect(screen.getByText(/Entrega estimada/)).toBeInTheDocument();
    });
  });

  it.each([
    ["2027-01-05T15:30:00.000Z", /5 de janeiro/],
    [undefined, null],
  ])("points to the store when no other payment can be opened (%s)", async (retryAfter, date) => {
    const user = open(unpaid);

    api.pay = () =>
      Response.json(
        { error: "Ainda não dá para abrir outro.", code: "PAYMENT_GATEWAY_OFF", retryAfter },
        { status: 409 },
      );
    await user.click(screen.getByRole("button", { name: "Pagar pedido" }));

    expect(await screen.findByText("Ainda não dá para abrir outro.")).toHaveFocus();
    expect(pay()).toBeNull();
    expect(screen.getByRole("link", { name: /@/ })).toHaveAttribute(
      "href",
      expect.stringMatching(/^mailto:/),
    );

    if (date) {
      expect(screen.getByText(date)).toBeInTheDocument();
    } else {
      expect(screen.queryByText(/a partir de/)).toBeNull();
    }
  });
});

describe("OrderView with PIX payment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders PIX payment block with QR code, Copia e Cola code, and instructions", () => {
    render(<OrderView initialOrder={mockPixOrder} cancelledAtProvider={false} paymentMethods={methods} />);

    expect(screen.getByText("Pagamento via PIX")).toBeInTheDocument();
    expect(screen.getAllByText("Aguardando pagamento")).toHaveLength(2);
    expect(screen.getByAltText("QR Code PIX")).toBeInTheDocument();
    expect(
      screen.getByDisplayValue("00020126360014BR.GOV.BCB.PIX0114TESTE1234567890"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copiar código PIX" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /já fiz o pagamento/i }),
    ).toBeInTheDocument();
  });

  it("copies PIX code to clipboard and updates button text", async () => {
    const user = userEvent.setup();

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    });

    render(<OrderView initialOrder={mockPixOrder} cancelledAtProvider={false} paymentMethods={methods} />);

    const copyButton = screen.getByRole("button", { name: "Copiar código PIX" });
    await user.click(copyButton);

    expect(writeTextMock).toHaveBeenCalledWith(
      "00020126360014BR.GOV.BCB.PIX0114TESTE1234567890",
    );
    expect(screen.getByRole("button", { name: "Copiado" })).toBeInTheDocument();
  });

  it("renders Paid state when order is PAID", () => {
    const paidOrder: Order = {
      ...mockPixOrder,
      status: "PAID",
      paidAt: new Date().toISOString(),
    };

    render(<OrderView initialOrder={paidOrder} cancelledAtProvider={false} paymentMethods={methods} />);

    expect(screen.getAllByText("Pago")).toHaveLength(2);
    expect(screen.queryByText("Pagamento via PIX")).not.toBeInTheDocument();
  });
});

describe("where the order is", () => {
  const shipped: Order = {
    ...mockPixOrder,
    status: "SHIPPED",
    trackingCode: "BR123456789BR",
    trackingUrl: "https://rastreamento.correios.com.br/BR123456789BR",
  };
  const show = (order: Order) =>
    render(<OrderView initialOrder={order} cancelledAtProvider={false} paymentMethods={null} />);

  it("shows the code and the page of a shipped order", () => {
    show(shipped);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Seu pedido está a caminho",
    );
    expect(screen.getByText("BR123456789BR")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Acompanhar a entrega" }),
    ).toHaveAttribute("href", shipped.trackingUrl);
  });

  it("says when a shipment has no code", () => {
    show({ ...shipped, trackingCode: null, trackingUrl: null });

    expect(
      screen.getByText("Esta entrega não tem código de rastreio."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Acompanhar a entrega" })).toBeNull();
  });

  it.each([
    ["DELIVERED", "Pedido entregue"],
    ["CANCELLED", "Pedido cancelado"],
    ["REFUNDED", "Pedido reembolsado"],
  ] as const)("names a %s order", (status, heading) => {
    show({ ...shipped, status });

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(heading);
  });
});

describe("a cancelled order, opened again", () => {
  const cancelled: Order = {
    ...mockPixOrder,
    status: "CANCELLED",
    cancelledAt: "2027-01-02T12:00:00.000Z",
  };
  const note = () => screen.queryByText(/Não há pagamento registrado neste pedido/);
  const show = (order: Order) =>
    render(<OrderView initialOrder={order} cancelledAtProvider={false} paymentMethods={null} />);

  it.each([
    ["PIX", cancelled],
    ["card", { ...cancelled, paymentMethod: "CREDIT_CARD", pixPayload: null }],
  ] as const)("says where to write when no payment was recorded (%s)", (_, order) => {
    show(order);

    expect(note()).toHaveTextContent(/Se você chegou a pagar, escreva para .+@.+\.$/);
    expect(screen.getByRole("link", { name: /@/ })).toHaveAttribute(
      "href",
      expect.stringMatching(/^mailto:/),
    );
  });

  it.each([
    ["refunded", { ...cancelled, status: "REFUNDED", refundedAt: "2027-01-02T12:00:00.000Z" }],
    ["cancelled, with the money given back", { ...cancelled, refundedAt: "2027-01-02T12:00:00.000Z" }],
    ["cancelled, with a recorded payment", { ...cancelled, paidAt: "2027-01-02T11:00:00.000Z" }],
    ["still open", mockPixOrder],
  ] as const)("does not when it is %s", (_, order) => {
    show(order);

    expect(note()).toBeNull();
  });
});

describe("cancelling an unpaid order", () => {
  const unpaid: Order = {
    ...mockPixOrder,
    paymentMethod: "CREDIT_CARD",
    pixPayload: null,
    pixQrCode: null,
  };
  const open = () => screen.getByRole("button", { name: "Cancelar pedido" });

  afterEach(() => vi.restoreAllMocks());

  /** The order view, and what this app's routes answer it, in order. */
  function view(order: Order, ...answers: (Response | Error)[]) {
    const fetchMock = vi.fn();
    answers.forEach((answer) =>
      answer instanceof Error
        ? fetchMock.mockRejectedValueOnce(answer)
        : fetchMock.mockResolvedValueOnce(answer),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    render(
      <OrderView initialOrder={order} cancelledAtProvider={false} paymentMethods={methods} />,
    );

    return fetchMock;
  }

  async function confirmCancel() {
    const user = userEvent.setup();

    await user.click(open());
    await user.click(screen.getByRole("button", { name: "Sim, cancelar" }));
  }

  const heading = () => screen.getByRole("heading", { level: 1 });

  it("asks first, and goes back without calling anything", async () => {
    const user = userEvent.setup();
    const fetchMock = view(unpaid);

    await user.click(open());
    expect(screen.getByRole("group", { name: /Cancelar este pedido/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Manter pedido" }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(open()).toHaveFocus();
  });

  it("cancels, and says so", async () => {
    const fetchMock = view(unpaid, Response.json({ ...unpaid, status: "CANCELLED" }));

    await confirmCancel();

    expect(fetchMock).toHaveBeenCalledWith("/api/orders/order-pix-1/cancel", { method: "POST" });
    await waitFor(() => expect(heading()).toHaveTextContent("Pedido cancelado"));
    expect(heading()).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Cancelar pedido" })).toBeNull();
    expect(screen.getByText(/Se você chegou a pagar/)).toBeInTheDocument();
  });

  it("does not promise that nothing was charged when a payment was possible", async () => {
    view(mockPixOrder, Response.json({ ...mockPixOrder, status: "CANCELLED" }));

    const user = userEvent.setup();
    await user.click(open());
    expect(screen.getByRole("group", { name: /Cancelar este pedido/ })).toHaveTextContent(
      "Se você já pagou, não cancele",
    );
    await user.click(screen.getByRole("button", { name: "Sim, cancelar" }));

    expect(await screen.findByText(/Se você chegou a pagar/)).toBeInTheDocument();
    expect(screen.queryByText(/Nada foi cobrado/)).toBeNull();
  });

  it("reads the order again when it was paid meanwhile", async () => {
    view(
      unpaid,
      Response.json({ error: "x" }, { status: 409 }),
      Response.json({ ...unpaid, status: "PAID" }),
    );

    await confirmCancel();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "já foi pago, e por isso não foi cancelado",
    );
    expect(screen.getAllByText("Pago").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Cancelar pedido" })).toBeNull();
  });

  describe("when the payment was made and only its confirmation is late", () => {
    const awaiting = () =>
      Response.json(
        { error: "O pagamento já foi feito.", code: "PAYMENT_AWAITING_CONFIRMATION" },
        { status: 409 },
      );

    it.each([
      ["unpaid", unpaid],
      ["sent to the gateway", { ...unpaid, paymentUrl: "https://gateway.test/1" }],
      ["PIX", mockPixOrder],
    ])("shows it as being confirmed (%s)", async (_, order) => {
      view(order, awaiting());

      await confirmCancel();

      expect(await screen.findByText("O pagamento já foi feito.")).toHaveFocus();
      expect(screen.getByText("Confirmando o pagamento")).toBeInTheDocument();
      expect(screen.getByRole("progressbar")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).toBeNull();
      // Nothing left to pay with, and nothing left to cancel with.
      expect(screen.queryAllByRole("button")).toEqual([]);
      expect(screen.queryByText("Pagamento via PIX")).toBeNull();
    });

    it("says who to write to once it stops looking for the confirmation", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });

      try {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        view(unpaid);
        global.fetch = vi.fn((url: string) =>
          Promise.resolve(url.endsWith("/cancel") ? awaiting() : Response.json(unpaid)),
        ) as unknown as typeof fetch;

        await user.click(open());
        await user.click(screen.getByRole("button", { name: "Sim, cancelar" }));
        await screen.findByText("O pagamento já foi feito.");
        expect(screen.queryByText(/Se a confirmação demorar/)).toBeNull();

        await act(() => vi.advanceTimersByTimeAsync(75_000));

        expect(screen.getByText(/Se a confirmação demorar/)).toBeInTheDocument();
        expect(screen.queryByRole("progressbar")).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it("looks for the confirmation again after it had stopped", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });

      try {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        let found: Order = unpaid;
        view(unpaid);
        global.fetch = vi.fn((url: string) =>
          Promise.resolve(url.endsWith("/cancel") ? awaiting() : Response.json(found)),
        ) as unknown as typeof fetch;
        await act(() => vi.advanceTimersByTimeAsync(75_000));

        await user.click(open());
        await user.click(screen.getByRole("button", { name: "Sim, cancelar" }));
        await screen.findByText("O pagamento já foi feito.");

        found = { ...unpaid, status: "PAID", paidAt: new Date().toISOString() };
        await act(() => vi.advanceTimersByTimeAsync(3_000));

        expect(screen.queryByText("O pagamento já foi feito.")).toBeNull();
        expect(screen.getByText(/Entrega estimada/)).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it("gives the reason of any other refusal, and keeps the order", async () => {
    view(
      unpaid,
      Response.json({ error: "Este pedido não pode mais ser cancelado." }, { status: 409 }),
      Response.json(unpaid),
    );

    await confirmCancel();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Este pedido não pode mais ser cancelado.",
    );
    expect(open()).toBeEnabled();
  });

  it("says the API is busy and keeps the order", async () => {
    view(
      unpaid,
      Response.json({ error: "Muitas tentativas." }, { status: 429, headers: { "retry-after": "30" } }),
    );

    await confirmCancel();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Muitas tentativas. Tente de novo em 30 segundos.",
    );
    expect(open()).toBeInTheDocument();
  });

  it("looks at the order when no answer came, and believes it", async () => {
    view(unpaid, new TypeError("offline"), Response.json({ ...unpaid, status: "CANCELLED" }));

    await confirmCancel();

    await waitFor(() => expect(heading()).toHaveTextContent("Pedido cancelado"));
  });

  it("does not claim either way when the order cannot be read", async () => {
    view(unpaid, new TypeError("offline"), new TypeError("offline"));

    await confirmCancel();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não conseguimos confirmar o cancelamento",
    );
  });

  it.each(["PAID", "SHIPPED", "CANCELLED"] as const)("is not offered when %s", (status) => {
    view({ ...unpaid, status });

    expect(screen.queryByRole("button", { name: "Cancelar pedido" })).toBeNull();
  });
});
