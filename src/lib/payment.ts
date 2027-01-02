import type { components } from "@/lib/api/schema";

import { bareDocument, hasDocumentShape } from "./buyer-document";

export type PaymentMethods = components["schemas"]["PaymentMethodsResponse"];
export type PaymentMethod = PaymentMethods["methods"][number];

/** What the customer's choice adds to a checkout or to paying again. */
export type PaymentFields = Pick<
  components["schemas"]["PayOrderDto"],
  "paymentMethod" | "buyerDocument"
>;

/**
 * Each method in words. The type makes one added upstream fail the typecheck
 * here until it has them.
 */
export const PAYMENT_COPY: Readonly<
  Record<
    PaymentMethod,
    { label: string; tag: string; about: string; next: string }
  >
> = {
  PIX: {
    label: "PIX",
    tag: "Aprovação imediata",
    about:
      "Código Copia e Cola e QR Code dinâmico gerados na hora para pagamento no app do seu banco.",
    next: "O QR Code dinâmico será gerado logo após a confirmação. O pagamento é confirmado automaticamente em segundos.",
  },
  CREDIT_CARD: {
    label: "Cartão de crédito",
    tag: "Até 12x parcelado",
    about:
      "Ambiente seguro do Mercado Pago com proteção antifraude e parcelamento transparente.",
    next: "Ao finalizar, você segue para o checkout seguro do Mercado Pago para digitar o cartão e escolher as parcelas.",
  },
  STRIPE: {
    label: "Pagar com Stripe",
    tag: "Página segura da Stripe",
    about: "Você escolhe como pagar na página da Stripe e volta para a loja.",
    next: "Ao finalizar, você segue para a página da Stripe. A loja não recebe os dados do pagamento.",
  },
};

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === "string" && Object.hasOwn(PAYMENT_COPY, value);
}

/**
 * The payment half of a request body, or the sentence that refuses it. Both
 * fields are optional in the API, which answers with a code when it misses one.
 */
export function readPaymentFields(
  body: unknown,
): [PaymentFields, null] | [null, string] {
  const { paymentMethod, buyerDocument } = (body ?? {}) as Record<
    string,
    unknown
  >;
  const fields: PaymentFields = {};

  if (paymentMethod !== undefined) {
    if (!isPaymentMethod(paymentMethod)) {
      return [null, "Escolha uma forma de pagamento."];
    }

    fields.paymentMethod = paymentMethod;
  }

  if (buyerDocument !== undefined) {
    const bare =
      typeof buyerDocument === "string" ? bareDocument(buyerDocument) : "";

    if (!hasDocumentShape(bare)) {
      return [null, "Confira o CPF ou CNPJ."];
    }

    fields.buyerDocument = bare;
  }

  return [fields, null];
}
