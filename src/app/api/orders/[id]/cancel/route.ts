import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { unwrap } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { errorResponse } from "@/lib/auth/api-response";
import { customerApi } from "@/lib/auth/session";

/**
 * A customer giving up an order that is not paid yet. The API decides whether
 * it still can be, and answers 409 once it cannot.
 */
const COPY = {
  403: "Esta conta não pode cancelar este pedido.",
  404: "Pedido não encontrado.",
  409: "Este pedido não pode mais ser cancelado. Recarregue a página para conferir.",
  429: "Muitas tentativas. Aguarde um momento antes de tentar de novo.",
  503: "O serviço está ocupado. Tente de novo em instantes.",
  504: "O servidor demorou demais para responder. Recarregue a página e confira se o pedido foi cancelado.",
} as const;

export async function POST(
  _request: NextRequest,
  context: RouteContext<"/api/orders/[id]/cancel">,
) {
  const { id } = await context.params;
  const api = await customerApi();

  if (!api) {
    return NextResponse.json({ error: "Sessão expirada." }, { status: 401 });
  }

  try {
    return NextResponse.json(
      unwrap(
        await api.POST("/orders/{id}/cancel", { params: { path: { id } } }),
      ),
    );
  } catch (error) {
    if (error instanceof ApiError && error.isUnauthorized) {
      return NextResponse.json({ error: "Sessão expirada." }, { status: 401 });
    }

    return errorResponse(error, COPY);
  }
}
