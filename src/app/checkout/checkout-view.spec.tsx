import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CheckoutView } from "./checkout-view";
import type { components } from "@/lib/api/schema";
import type { PaymentMethods } from "@/lib/payment";

type Cart = components["schemas"]["CartResponse"];

const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}));

const mockCart: Cart = {
  items: [
    {
      variantId: "v1",
      quantity: 2,
      product: {
        id: "p1",
        name: "Camiseta Preta",
        slug: "camiseta-preta",
        priceCents: 10000,
        status: "ACTIVE",
        weightGrams: null,
      },
      variant: {
        id: "v1",
        label: "M",
        position: 1,
        stockQuantity: 10,
      },
    },
  ],
  itemsSubtotalCents: 20000,
  itemCount: 2,
};

const mockMethods: PaymentMethods = {
  methods: ["PIX", "CREDIT_CARD"],
  requiresBuyerDocument: [],
};

const mockQuoteResponse = {
  itemsSubtotalCents: 20000,
  options: [
    {
      code: "padrao-sudeste",
      label: "Entrega padrão",
      priceCents: 1990,
      estimatedDays: 5,
      carrier: "Correios",
      orderTotalCents: 21990,
    },
    {
      code: "expressa-sudeste",
      label: "Entrega expressa",
      priceCents: 3990,
      estimatedDays: 2,
      carrier: "Sedex",
      orderTotalCents: 23990,
    },
  ],
};

describe("CheckoutView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders address form, checkout sections, and initial disabled submit button", () => {
    render(<CheckoutView initialCart={mockCart} paymentMethods={mockMethods} />);

    expect(screen.getByRole("heading", { name: "Finalizar pedido" })).toBeInTheDocument();
    expect(screen.getByLabelText(/cep/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/endereço/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/número/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/bairro/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/cidade/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/uf/i)).toBeInTheDocument();

    const checkoutButton = screen.getByRole("button", {
      name: /finalizar pedido/i,
    });
    expect(checkoutButton).toBeDisabled();
    expect(
      screen.getByText("Informe o endereço de entrega para finalizar."),
    ).toBeInTheDocument();
  });

  it("formats CEP with mask and triggers address lookup and shipping quote on 8 digits", async () => {
    const user = userEvent.setup();

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (typeof url === "string" && url.includes("/api/shipping/cep/01310200")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              street: "Avenida Paulista",
              neighborhood: "Bela Vista",
              city: "São Paulo",
              state: "SP",
            }),
        } as Response);
      }

      if (typeof url === "string" && url.includes("/api/shipping/quote")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockQuoteResponse),
        } as Response);
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as Response);
    });

    render(<CheckoutView initialCart={mockCart} paymentMethods={mockMethods} />);

    const cepInput = screen.getByLabelText(/cep/i);
    await user.type(cepInput, "01310200");

    expect(cepInput).toHaveValue("01310-200");

    await waitFor(() => {
      expect(screen.getByLabelText(/endereço/i)).toHaveValue("Avenida Paulista");
      expect(screen.getByLabelText(/bairro/i)).toHaveValue("Bela Vista");
      expect(screen.getByLabelText(/cidade/i)).toHaveValue("São Paulo");
      expect(screen.getByLabelText(/uf/i)).toHaveValue("SP");
    });

    // Check freight options rendered
    await waitFor(() => {
      expect(screen.getByText("Entrega padrão")).toBeInTheDocument();
      expect(screen.getByText("Entrega expressa")).toBeInTheDocument();
    });
  });

  it("enables checkout button when address is complete and freight option selected", async () => {
    const user = userEvent.setup();

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (typeof url === "string" && url.includes("/api/shipping/cep/01310200")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              street: "Avenida Paulista",
              neighborhood: "Bela Vista",
              city: "São Paulo",
              state: "SP",
            }),
        } as Response);
      }

      if (typeof url === "string" && url.includes("/api/shipping/quote")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockQuoteResponse),
        } as Response);
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as Response);
    });

    render(<CheckoutView initialCart={mockCart} paymentMethods={mockMethods} />);

    await user.type(screen.getByLabelText(/cep/i), "01310200");

    await waitFor(() => {
      expect(screen.getByLabelText(/endereço/i)).toHaveValue("Avenida Paulista");
    });

    const numberInput = screen.getByLabelText(/número/i);
    await user.type(numberInput, "1000");

    await waitFor(() => {
      const checkoutButton = screen.getByRole("button", {
        name: /finalizar pedido/i,
      });
      expect(checkoutButton).not.toBeDisabled();
    });
  });

  it("submits order and redirects to payment url", async () => {
    const user = userEvent.setup();

    const locationMock = { href: "" };
    Object.defineProperty(window, "location", {
      value: locationMock,
      writable: true,
      configurable: true,
    });

    global.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (typeof url === "string" && url.includes("/api/shipping/cep/01310200")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              street: "Avenida Paulista",
              neighborhood: "Bela Vista",
              city: "São Paulo",
              state: "SP",
            }),
        } as Response);
      }

      if (typeof url === "string" && url.includes("/api/shipping/quote")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockQuoteResponse),
        } as Response);
      }

      if (typeof url === "string" && url.includes("/api/orders") && init?.method === "POST") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              id: "order-123",
              payment: {
                mode: "hosted",
                url: "https://checkout.stripe.com/pay/cs_test_123",
              },
            }),
        } as Response);
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as Response);
    });

    render(<CheckoutView initialCart={mockCart} paymentMethods={mockMethods} />);

    await user.type(screen.getByLabelText(/cep/i), "01310200");
    await waitFor(() => {
      expect(screen.getByLabelText(/endereço/i)).toHaveValue("Avenida Paulista");
    });

    await user.type(screen.getByLabelText(/número/i), "1000");

    const checkoutButton = await screen.findByRole("button", {
      name: /finalizar pedido/i,
    });
    await user.click(checkoutButton);

    await waitFor(() => {
      expect(window.location.href).toBe("https://checkout.stripe.com/pay/cs_test_123");
    });

    // Back from there, the browser may show this page as it was left.
    act(() => {
      window.dispatchEvent(
        Object.assign(new Event("pageshow"), { persisted: true }),
      );
    });
    expect(screen.queryByRole("button", { name: "Finalizando" })).toBeNull();
    expect(screen.getByRole("link", { name: "Ver meus pedidos" })).toBeInTheDocument();
  });

  it("handles 409 conflict when item is out of stock", async () => {
    const user = userEvent.setup();

    global.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (typeof url === "string" && url.includes("/api/shipping/cep/01310200")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              street: "Avenida Paulista",
              neighborhood: "Bela Vista",
              city: "São Paulo",
              state: "SP",
            }),
        } as Response);
      }

      if (typeof url === "string" && url.includes("/api/shipping/quote")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockQuoteResponse),
        } as Response);
      }

      if (typeof url === "string" && url.includes("/api/orders") && init?.method === "POST") {
        return Promise.resolve({
          ok: false,
          status: 409,
          json: () => Promise.resolve({ message: "Item out of stock" }),
        } as Response);
      }

      if (typeof url === "string" && url.endsWith("/api/cart")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              items: [
                {
                  ...mockCart.items[0],
                  variant: {
                    ...mockCart.items[0].variant,
                    stockQuantity: 0,
                  },
                },
              ],
              itemsSubtotalCents: 20000,
              itemCount: 2,
            }),
        } as Response);
      }

      if (typeof url === "string" && url.includes("/api/cart/items/")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              items: [],
              itemsSubtotalCents: 0,
              itemCount: 0,
            }),
        } as Response);
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as Response);
    });

    render(<CheckoutView initialCart={mockCart} paymentMethods={mockMethods} />);

    await user.type(screen.getByLabelText(/cep/i), "01310200");
    await waitFor(() => {
      expect(screen.getByLabelText(/endereço/i)).toHaveValue("Avenida Paulista");
    });

    await user.type(screen.getByLabelText(/número/i), "1000");

    const checkoutButton = await screen.findByRole("button", {
      name: /finalizar pedido/i,
    });
    await user.click(checkoutButton);

    await waitFor(() => {
      expect(screen.getByText("Esgotado")).toBeInTheDocument();
    });
  });

  it("renders PIX and Credit Card payment methods and allows selection", async () => {
    const user = userEvent.setup();

    render(<CheckoutView initialCart={mockCart} paymentMethods={mockMethods} />);

    const pixButton = screen.getByRole("button", { name: /pix/i });
    const cardButton = screen.getByRole("button", { name: /cartão de crédito/i });

    expect(pixButton).toBeInTheDocument();
    expect(cardButton).toBeInTheDocument();
    expect(pixButton).toHaveAttribute("aria-pressed", "true");
    expect(cardButton).toHaveAttribute("aria-pressed", "false");

    await user.click(cardButton);
    expect(cardButton).toHaveAttribute("aria-pressed", "true");
    expect(pixButton).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText(/checkout seguro do mercado pago/i)).toBeInTheDocument();

    await user.click(pixButton);
    expect(pixButton).toHaveAttribute("aria-pressed", "true");
    expect(cardButton).toHaveAttribute("aria-pressed", "false");
  });

  it("submits order with PIX and navigates to order page", async () => {
    const user = userEvent.setup();

    global.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (typeof url === "string" && url.includes("/api/shipping/cep/01310200")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              street: "Avenida Paulista",
              neighborhood: "Bela Vista",
              city: "São Paulo",
              state: "SP",
            }),
        } as Response);
      }

      if (typeof url === "string" && url.includes("/api/shipping/quote")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockQuoteResponse),
        } as Response);
      }

      if (typeof url === "string" && url.includes("/api/orders") && init?.method === "POST") {
        const parsed = JSON.parse(init.body as string) as { paymentMethod?: string };
        expect(parsed.paymentMethod).toBe("PIX");

        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              id: "order-pix-456",
              paymentMethod: "PIX",
              pixPayload: "00020126360014BR.GOV.BCB.PIX...",
              payment: {
                mode: "hosted",
                url: null,
              },
            }),
        } as Response);
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as Response);
    });

    render(<CheckoutView initialCart={mockCart} paymentMethods={mockMethods} />);

    await user.type(screen.getByLabelText(/cep/i), "01310200");
    await waitFor(() => {
      expect(screen.getByLabelText(/endereço/i)).toHaveValue("Avenida Paulista");
    });

    await user.type(screen.getByLabelText(/número/i), "1000");

    const checkoutButton = await screen.findByRole("button", {
      name: /finalizar pedido/i,
    });
    await user.click(checkoutButton);

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/pedido/order-pix-456");
    });
  });

  describe("the payment methods", () => {
    const CPF = "529.982.247-25";
    const withDocument: PaymentMethods = {
      methods: ["PIX", "CREDIT_CARD"],
      requiresBuyerDocument: ["PIX"],
    };
    const finish = () => screen.getByRole("button", { name: /finalizar pedido/i });

    /** Up to a form that only the payment can still hold back. */
    async function fillCheckout(
      paymentMethods: PaymentMethods | null,
      answers: { order?: Response; methods?: Response | Promise<Response> } = {},
    ) {
      const user = userEvent.setup();
      const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
      fetchMock.mockImplementation(async (url) => {
        if (url.includes("/api/shipping/cep/")) {
          return Response.json({ street: "Avenida Paulista", city: "São Paulo", state: "SP" });
        }
        if (url.includes("/api/shipping/quote")) return Response.json(mockQuoteResponse);
        if (url === "/api/payments/methods") return answers.methods ?? Response.json(mockMethods);

        return answers.order ?? Response.json({ id: "o1", payment: null });
      });
      global.fetch = fetchMock as typeof fetch;

      render(<CheckoutView initialCart={mockCart} paymentMethods={paymentMethods} />);
      await user.type(screen.getByLabelText(/cep/i), "01310200");
      await waitFor(() => {
        expect(screen.getByLabelText(/endereço/i)).toHaveValue("Avenida Paulista");
      });
      await user.type(screen.getByLabelText(/número/i), "1000");

      const placed = () =>
        fetchMock.mock.calls
          .filter(([url]) => url === "/api/orders")
          .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);

      return { user, placed };
    }

    it("offers only what the API lists, with the first one chosen", () => {
      render(
        <CheckoutView
          initialCart={mockCart}
          paymentMethods={{ methods: ["CREDIT_CARD", "STRIPE"], requiresBuyerDocument: [] }}
        />,
      );

      expect(screen.queryByRole("button", { name: /pix/i })).toBeNull();
      expect(screen.getByRole("button", { name: /cartão/i })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: /stripe/i })).toHaveAttribute("aria-pressed", "false");
    });

    it("asks for the document, masks it and sends it bare", async () => {
      const { user, placed } = await fillCheckout(withDocument);
      const field = screen.getByLabelText("CPF ou CNPJ");

      await user.click(finish());
      expect(placed()).toHaveLength(0);
      expect(field).toHaveFocus();
      expect(field).toBeInvalid();

      await user.type(field, "52998224724");
      await user.click(finish());
      expect(placed()).toHaveLength(0);
      expect(screen.getByRole("alert")).toHaveTextContent(/não é válido/);

      await user.type(field, "{Backspace}5");
      expect(field).toHaveValue(CPF);
      await user.click(finish());
      await waitFor(() => {
        expect(placed()).toEqual([
          expect.objectContaining({ paymentMethod: "PIX", buyerDocument: "52998224725" }),
        ]);
      });
    });

    it("keeps the caret in place when the document is corrected in the middle", async () => {
      const { user } = await fillCheckout(withDocument);
      const field = screen.getByLabelText<HTMLInputElement>("CPF ou CNPJ");

      await user.type(field, "52998224725");
      await user.type(field, "{Backspace}1", {
        initialSelectionStart: 2,
        initialSelectionEnd: 2,
      });

      expect(field).toHaveValue("519.982.247-25");
      expect(field.selectionStart).toBe(2);
    });

    it("neither asks for nor sends a document the method does not need", async () => {
      const { user, placed } = await fillCheckout(withDocument);

      await user.type(screen.getByLabelText("CPF ou CNPJ"), CPF);
      await user.click(screen.getByRole("button", { name: /cartão/i }));
      expect(screen.queryByLabelText("CPF ou CNPJ")).toBeNull();

      await user.click(finish());
      await waitFor(() => {
        expect(placed()).toHaveLength(1);
      });
      expect(placed()[0]).not.toHaveProperty("buyerDocument");
    });

    it("shows and focuses the field when the API asks for the document", async () => {
      const { user } = await fillCheckout(mockMethods, {
        order: Response.json(
          { error: "Informe o CPF ou CNPJ.", code: "BUYER_DOCUMENT_REQUIRED" },
          { status: 400 },
        ),
      });

      expect(screen.queryByLabelText("CPF ou CNPJ")).toBeNull();
      await user.click(finish());

      expect(await screen.findByLabelText("CPF ou CNPJ")).toHaveFocus();
      expect(screen.getByRole("alert")).toHaveTextContent("Informe o CPF ou CNPJ.");
    });

    it("reloads the methods and asks for another when one is gone", async () => {
      const { user } = await fillCheckout(mockMethods, {
        order: Response.json(
          { error: "Escolha outra.", code: "PAYMENT_METHOD_UNAVAILABLE" },
          { status: 503 },
        ),
        methods: Response.json({ methods: ["CREDIT_CARD"], requiresBuyerDocument: [] }),
      });

      await user.click(finish());

      expect(await screen.findByRole("alert")).toHaveTextContent("Escolha outra.");
      expect(screen.queryByRole("button", { name: /pix/i })).toBeNull();
      expect(screen.getByRole("button", { name: /cartão/i })).toHaveAttribute("aria-pressed", "false");
      expect(finish()).toBeDisabled();

      await user.click(screen.getByRole("button", { name: /cartão/i }));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(finish()).toBeEnabled();
    });

    it("drops a method picked during the reload that did not come back", async () => {
      let answer: (response: Response) => void = () => undefined;
      const { user } = await fillCheckout(mockMethods, {
        order: Response.json(
          { error: "Escolha outra.", code: "PAYMENT_METHOD_UNAVAILABLE" },
          { status: 503 },
        ),
        methods: new Promise((resolve) => {
          answer = resolve;
        }),
      });

      await user.click(finish());
      expect(await screen.findByRole("alert")).toHaveTextContent("Escolha outra.");
      await user.click(screen.getByRole("button", { name: /pix/i }));
      answer(Response.json({ methods: ["CREDIT_CARD"], requiresBuyerDocument: [] }));

      await waitFor(() => {
        expect(screen.queryByRole("button", { name: /pix/i })).toBeNull();
      });
      expect(finish()).toBeDisabled();
    });

    it("forgets the document once the order is placed", async () => {
      const { user, placed } = await fillCheckout(withDocument);

      await user.type(screen.getByLabelText("CPF ou CNPJ"), CPF);
      await user.click(finish());

      await waitFor(() => {
        expect(placed()).toHaveLength(1);
      });
      await waitFor(() => {
        expect(screen.getByLabelText("CPF ou CNPJ")).toHaveValue("");
      });
    });

    it.each([
      ["none is available", { methods: [], requiresBuyerDocument: [] }, /nenhuma forma de pagamento/i],
      ["they cannot be read", null, /não conseguimos carregar as formas de pagamento/i],
    ])("holds the order back while %s, and tries again", async (_, methods, copy) => {
      const { user } = await fillCheckout(methods);

      expect(screen.getByText(copy)).toBeInTheDocument();
      expect(finish()).toBeDisabled();

      await user.click(screen.getByRole("button", { name: "Tentar de novo" }));

      expect(await screen.findByRole("button", { name: /pix/i })).toHaveAttribute("aria-pressed", "true");
      expect(finish()).toBeEnabled();
    });
  });

  /** Fills the form and presses the finish button, with the API answering as given. */
  async function placeOrderAgainst(
    orderStatus: number | "a dropped connection",
    cartAfter: Cart = mockCart,
    refreshStatus = 200,
  ) {
    const user = userEvent.setup();
    const reply = (status: number, body: unknown) =>
      Promise.resolve(new Response(JSON.stringify(body), { status }));

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/api/shipping/cep/")) {
        return reply(200, { street: "Avenida Paulista", city: "São Paulo", state: "SP" });
      }
      if (url.includes("/api/shipping/quote")) return reply(200, mockQuoteResponse);
      if (url === "/api/orders") {
        return orderStatus === "a dropped connection"
          ? Promise.reject(new TypeError("Failed to fetch"))
          : reply(orderStatus, { error: "x" });
      }
      if (url === "/api/auth/refresh") {
        return reply(refreshStatus, { error: "Tente em instantes." });
      }

      return reply(200, cartAfter);
    });

    render(<CheckoutView initialCart={mockCart} paymentMethods={mockMethods} />);
    await user.type(screen.getByLabelText(/cep/i), "01310200");
    await waitFor(() => {
      expect(screen.getByLabelText(/endereço/i)).toHaveValue("Avenida Paulista");
    });
    await user.type(screen.getByLabelText(/número/i), "1000");
    await user.click(
      await screen.findByRole("button", { name: /finalizar pedido/i }),
    );
  }

  it.each([
    ["a 504", 504, mockCart],
    ["a 502", 502, mockCart],
    ["a dropped connection", "a dropped connection" as const, mockCart],
    [
      "a 409 that finds the sacola empty with no line to blame",
      409,
      { items: [], itemsSubtotalCents: 0, itemCount: 0 },
    ],
  ])(
    "after %s, sends the customer to their orders instead of offering to finish again",
    async (_, status, cartAfter) => {
      await placeOrderAgainst(status, cartAfter);

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "O pedido pode ter sido criado",
      );
      expect(
        screen.getByRole("link", { name: "Ver meus pedidos" }),
      ).toHaveAttribute("href", "/minha-conta/pedidos");
      expect(
        screen.queryByRole("button", { name: /finalizar/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Ver o catálogo" }),
      ).not.toBeInTheDocument();
      expect(refreshMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["the session could not be renewed", 401, 502],
    ["the API refused the order", 503, 200],
  ])("still offers to finish when %s", async (_, orderStatus, refreshStatus) => {
    await placeOrderAgainst(orderStatus, mockCart, refreshStatus);

    expect(await screen.findByRole("alert")).not.toHaveTextContent(
      "O pedido pode ter sido criado",
    );
    expect(
      screen.getByRole("button", { name: /finalizar pedido/i }),
    ).toBeEnabled();
  });
});
