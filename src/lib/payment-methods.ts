import "server-only";

import { unstable_rethrow } from "next/navigation";

import { catalogApi, unwrap } from "@/lib/api/client";

import { isPaymentMethod, type PaymentMethods } from "./payment";

/**
 * The methods this store can take right now.
 *
 * Never cached: Next serves an expired entry once more before renewing it, and
 * on a quiet store that could offer a gateway that has been off for hours. The
 * limit is the brief one, since the screens have a retry for when it runs out.
 */
export async function listPaymentMethods(): Promise<PaymentMethods> {
  const { methods, requiresBuyerDocument } = unwrap(
    await catalogApi.GET("/payments/methods", { cache: "no-store" }),
  );

  return {
    methods: methods.filter(isPaymentMethod),
    requiresBuyerDocument: requiresBuyerDocument.filter(isPaymentMethod),
  };
}

/** The same for a page, which renders without them: null when the read fails. */
export async function paymentMethodsOrNull(): Promise<PaymentMethods | null> {
  try {
    return await listPaymentMethods();
  } catch (error) {
    unstable_rethrow(error);
    console.error("[api] formas de pagamento sem resposta:", error);

    return null;
  }
}
