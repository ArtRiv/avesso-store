import "server-only";

import { NextResponse } from "next/server";

import { ApiError, type ErrorBody } from "@/lib/api/errors";

/**
 * How a BFF route answers when the backend refuses.
 *
 * The backend's own message is not passed through. It is written for whoever
 * is holding the OpenAPI document, in English, and some of it is deliberately
 * vague in ways the storefront has to preserve rather than translate — a wrong
 * address, a wrong password and a Google-only account produce the same 401 on
 * purpose, and copy here that told them apart would undo that. An unconfirmed
 * address has its own 403, with a code, and only after the right password.
 *
 * So each route names its own pt-BR message per status, and this only carries
 * the shape and the one header that matters.
 */
export type StatusCopy = Readonly<Record<number, string>>;

type ErrorCode = NonNullable<ErrorBody["code"]>;
export type CodeCopy = Readonly<Partial<Record<ErrorCode, string>>>;

const FALLBACK = "Ocorreu um erro inesperado. Tente novamente em instantes.";
const GATEWAY_FALLBACK =
  "Não conseguimos completar a operação. Verifique sua conexão ou tente novamente mais tarde.";

const SHARED: StatusCopy = {
  429: "Muitas tentativas. Aguarde um momento antes de tentar de novo.",
  503: "O serviço está indisponível no momento. Tente novamente em instantes.",
  // Ours, not the backend's: the time ran out. A write may have been done all
  // the same, so the copy sends the person to look before they repeat it.
  504: "O servidor demorou demais para responder. Recarregue a página e confira antes de tentar de novo.",
};

/**
 * The refusals that carry a code say the same thing on every route, and more
 * than their status does. The code goes along, for the screen to act on it.
 */
const BY_CODE: Readonly<Record<ErrorCode, string>> = {
  PAYMENT_METHOD_UNAVAILABLE:
    "Esta forma de pagamento não está mais disponível. Escolha outra.",
  BUYER_DOCUMENT_REQUIRED: "Informe o CPF ou CNPJ para pagar desta forma.",
  PAYMENT_AWAITING_CONFIRMATION:
    "O pagamento já foi feito e a confirmação está a caminho. Não pague de novo: enviamos um e-mail quando ela chegar.",
  PAYMENT_GATEWAY_OFF:
    "Este pedido tem uma tentativa de pagamento em um processador que a loja não usa mais. Ela ainda pode ser paga, e por isso não dá para abrir outra agora.",
  EMAIL_NOT_VERIFIED:
    "O e-mail ainda não foi confirmado. Abra o link que enviamos ou peça um novo.",
};

/** `byCode` is for a screen whose reader is not the customer. */
export function errorResponse(
  error: unknown,
  copy: StatusCopy,
  byCode: CodeCopy = {},
): NextResponse {
  if (error instanceof Error && error.name === "TimeoutError") {
    return NextResponse.json(
      { error: copy[504] ?? SHARED[504] },
      { status: 504 },
    );
  }

  if (!(error instanceof ApiError)) {
    return NextResponse.json({ error: GATEWAY_FALLBACK }, { status: 502 });
  }

  const code = error.body?.code;
  const message =
    (code && (byCode[code] ?? BY_CODE[code])) ??
    copy[error.status] ??
    SHARED[error.status] ??
    FALLBACK;

  const headers = new Headers();

  // A rate limit that says when to come back is worth repeating verbatim —
  // the client honours it rather than guessing at a backoff.
  if (error.isRateLimited && error.retryAfterSeconds !== null) {
    headers.set("retry-after", String(error.retryAfterSeconds));
  }

  return NextResponse.json(
    { error: message, code, retryAfter: isoDate(error.body?.retryAfter) },
    { status: error.status, headers },
  );
}

function isoDate(value: unknown): string | undefined {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? value
    : undefined;
}

/** Nothing to return but success — the session lives in cookies. */
export function noContent(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

export function badRequest(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 400 });
}
