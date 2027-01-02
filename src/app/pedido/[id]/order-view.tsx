"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import {
  apiFetch,
  problemDetails,
  problemMessage,
  renewalFailed,
  SessionEndedError,
} from "@/lib/api/browser";
import { Badge } from "@/components/badge";
import { PaymentChoice, usePaymentChoice } from "@/components/payment-choice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WaitBar } from "@/components/wait-bar";
import {
  ORDER_STATUS_CLASS,
  ORDER_STATUS_LABEL,
} from "@/lib/order-status";
import type { components } from "@/lib/api/schema";
import { siteConfig } from "@/config/site";
import {
  estimatedDelivery,
  formatBRL,
  formatLongDateTime,
  formatOrderRef,
} from "@/lib/format";
import type { PaymentMethods } from "@/lib/payment";
import { usePageRestored } from "@/lib/use-page-restored";

type Order = components["schemas"]["OrderResponse"];
type PaidOrder = components["schemas"]["OrderWithPaymentResponse"];

/**
 * Polling, and when to stop.
 *
 * Two seconds to start with, backing off, and giving up after about a minute.
 * The giving up is not a failure state: the order exists, the money is in
 * flight, and the backend sends an e-mail when the webhook lands. Saying so is
 * more honest than a spinner that never stops — especially here, where a
 * webhook arriving while the service is hibernating is cut off at 30s and only
 * confirms on Stripe's retry, which can be minutes.
 */
const FIRST_INTERVAL_MS = 2000;
const MAX_INTERVAL_MS = 8000;
const GIVE_UP_AFTER_MS = 60_000;
/** A PIX is paid while this page is open, in another app: that takes longer. */
const GIVE_UP_ON_PIX_AFTER_MS = 10 * 60_000;

/** What the page is about, which changes with the order. */
const HEADING: Readonly<Record<Order["status"], string>> = {
  CREATED: "Recebemos seu pedido",
  PAID: "Recebemos seu pedido",
  SHIPPED: "Seu pedido está a caminho",
  DELIVERED: "Pedido entregue",
  CANCELLED: "Pedido cancelado",
  REFUNDED: "Pedido reembolsado",
};

const UNCONFIRMED =
  "Não conseguimos confirmar o cancelamento. Recarregue a página e confira antes de tentar de novo.";

/** The statuses that mean the webhook has been and gone. */
function isSettled(status: Order["status"]): boolean {
  return status !== "CREATED";
}

/** Why this order takes no payment right now, in the API's answer to trying. */
type Hold = {
  code: "PAYMENT_AWAITING_CONFIRMATION" | "PAYMENT_GATEWAY_OFF";
  message: string;
  retryAfter?: string;
};

async function holdFrom(response: Response): Promise<Hold | null> {
  const { code, retryAfter } = await problemDetails(response);

  return code === "PAYMENT_AWAITING_CONFIRMATION" ||
    code === "PAYMENT_GATEWAY_OFF"
    ? { code, retryAfter, message: await problemMessage(response) }
    : null;
}

export function OrderView({
  initialOrder,
  cancelledAtProvider,
  paymentMethods,
}: {
  initialOrder: Order;
  cancelledAtProvider: boolean;
  /** Null when they could not be read, or when the order no longer needs one. */
  paymentMethods: PaymentMethods | null;
}) {
  const [order, setOrder] = useState(initialOrder);
  // Each round of polling ends on its own. Starting another is what makes the
  // page look again after something happened to the payment.
  const [round, setRound] = useState(1);
  const [endedRound, setEndedRound] = useState(0);
  const gaveUp = endedRound === round;
  const [hold, setHold] = useState<Hold | null>(null);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const payment = usePaymentChoice(paymentMethods, initialOrder.paymentMethod);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [backFromGateway, setBackFromGateway] = useState(false);

  // The page comes back as it was left, and the order may not be.
  usePageRestored(() => {
    // Still on: the page was left for the payment page, or mid-request.
    if (paying) {
      setBackFromGateway(true);
      setPaying(false);
    }

    setRound((current) => current + 1);
    void readOrder();
  });

  const holdRef = useRef<HTMLParagraphElement>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const isPix = order.paymentMethod === "PIX";
  const hasPix = isPix && Boolean(order.pixPayload);

  useEffect(() => {
    if (isSettled(order.status) || gaveUp) {
      return;
    }

    const giveUpAt =
      Date.now() + (hasPix ? GIVE_UP_ON_PIX_AFTER_MS : GIVE_UP_AFTER_MS);

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let interval = FIRST_INTERVAL_MS;

    async function poll() {
      if (cancelled) {
        return;
      }

      if (Date.now() > giveUpAt) {
        setEndedRound(round);

        return;
      }

      try {
        const response = await apiFetch(`/api/orders/${order.id}`);

        if (response.ok) {
          const next = (await response.json()) as Order;

          if (!cancelled) {
            setOrder(next);

            if (isSettled(next.status)) {
              return;
            }
          }
        }
      } catch (error) {
        // A dead session is not something polling can fix.
        if (error instanceof SessionEndedError) {
          setEndedRound(round);

          return;
        }
      }

      interval = Math.min(interval * 1.5, MAX_INTERVAL_MS);
      timer = setTimeout(() => void poll(), interval);
    }

    timer = setTimeout(() => void poll(), interval);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [order.id, order.status, hasPix, round, gaveUp]);

  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState(false);

  const paid = order.status === "PAID";

  /**
   * An order the customer may have to pay from here.
   *
   * Three ways to get here, and all are ordinary rather than broken. The
   * payment provider can be down at checkout — the order is still created,
   * its stock is still decremented, and `payment` comes back null, because an
   * order with the wrong total would be unfixable while a missing payment
   * session is not. Or the buyer reached the gateway and came back without paying,
   * which only the marker on the cancel redirect can tell us. Or the gateway's
   * tab was closed, which nothing tells us: it looks like a late confirmation,
   * so the form comes once the wait is over. The API refuses a second payment.
   *
   * PIX orders with a payload do not need payment redirection: their QR and
   * Copia e Cola credentials are right here on this page.
   */
  const needsPayment =
    order.status === "CREATED" &&
    !hasPix &&
    !hold &&
    (order.paymentUrl === null || cancelledAtProvider || gaveUp);
  const waitingCard =
    order.status === "CREATED" && !needsPayment && !hasPix && !hold;
  /** The provider has the money: nothing left to pay, and nothing to cancel. */
  const awaiting = hold?.code === "PAYMENT_AWAITING_CONFIRMATION";
  /** The money may be on its way: nothing says the payment was given up. */
  const maybePaid =
    backFromGateway || (order.paymentUrl !== null && !cancelledAtProvider);
  const mayBeCharged =
    maybePaid || hasPix || hold?.code === "PAYMENT_GATEWAY_OFF";
  const arrival = estimatedDelivery(order.paidAt, order.shippingEtaDays);

  /** The order as it is now, or null when it cannot be read. */
  async function readOrder(): Promise<Order | null> {
    try {
      const response = await apiFetch(`/api/orders/${order.id}`);
      if (response.ok) {
        const next = (await response.json()) as Order;
        setOrder(next);

        return next;
      }
    } catch {
      // The page keeps what it has.
    }

    return null;
  }

  /** Puts the reason in the place of what it takes away, and looks again. */
  function showHold(held: Hold) {
    payment.forgetDocument();
    // The control that had the focus goes away with the form or the question.
    flushSync(() => {
      setHold(held);
      setRound((current) => current + 1);
    });
    holdRef.current?.focus();
  }

  function showCancelled(next: Order) {
    // The control that had the focus goes away with the status.
    flushSync(() => setOrder(next));
    headingRef.current?.focus();
  }

  /**
   * After an answer that does not say what happened, the order does. Says what
   * to tell the customer, or null once it shows as cancelled.
   */
  async function afterUnclearCancel(
    otherwise: () => Promise<string> | string,
  ): Promise<string | null> {
    const current = await readOrder();

    if (!current) {
      return UNCONFIRMED;
    }

    if (current.status === "CANCELLED") {
      showCancelled(current);

      return null;
    }

    return current.status === "CREATED"
      ? otherwise()
      : `Este pedido já foi pago, e por isso não foi cancelado. Para pedir o dinheiro de volta, escreva para ${siteConfig.legal.contact.email}.`;
  }

  async function cancel() {
    setCancelling(true);
    setCancelError(null);

    try {
      const response = await apiFetch(`/api/orders/${order.id}/cancel`, {
        method: "POST",
      });

      if (response.ok) {
        showCancelled((await response.json()) as Order);

        return;
      }

      const held = await holdFrom(response);

      if (held) {
        showHold(held);

        return;
      }

      // A failed renewal means the cancellation was never tried.
      const unclear =
        !renewalFailed(response) &&
        (response.status === 409 || response.status >= 500);

      setCancelError(
        unclear
          ? await afterUnclearCancel(() => problemMessage(response))
          : await problemMessage(response),
      );
    } catch (caught) {
      setCancelError(
        caught instanceof SessionEndedError
          ? "A sessão expirou. Entre novamente para cancelar este pedido."
          : await afterUnclearCancel(() => UNCONFIRMED),
      );
    } finally {
      setCancelling(false);
    }
  }

  async function checkStatus() {
    setChecking(true);
    await readOrder();
    setChecking(false);
    setChecked(true);
  }

  async function pay() {
    const fields = payment.read();

    if (!fields) {
      return;
    }

    setPaying(true);
    setPayError(null);

    let leaving = false;

    try {
      const response = await apiFetch(`/api/orders/${order.id}/pay`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(fields),
      });

      if (await payment.refused(response, fields.paymentMethod)) {
        return;
      }

      const held = await holdFrom(response);

      if (held) {
        showHold(held);

        return;
      }

      if (!response.ok) {
        setPayError(await problemMessage(response));

        return;
      }

      const next = (await response.json()) as PaidOrder;

      if (next.payment?.mode === "hosted" && next.payment.url) {
        leaving = true;
        payment.forgetDocument();
        window.location.href = next.payment.url;

        return;
      }

      // A PIX is paid on this page, where its code takes the place of the form.
      if (next.paymentMethod === "PIX" && next.pixPayload) {
        payment.forgetDocument();
        setOrder(next);
        setRound((current) => current + 1);
        headingRef.current?.focus();

        return;
      }

      // Still no way to pay: the provider has not recovered, or it issued a
      // mode this storefront cannot render. The order is untouched either way.
      setPayError(
        "Não conseguimos abrir a página de pagamento. Tente novamente em instantes.",
      );
    } catch (caught) {
      setPayError(
        caught instanceof SessionEndedError
          ? "A sessão expirou. Entre novamente para pagar este pedido."
          : "Não conseguimos falar com o servidor. Tente de novo.",
      );
    } finally {
      if (!leaving) {
        setPaying(false);
      }
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-8 px-6 py-12 text-center md:py-16">
      <p className="type-meta text-muted">
        Pedido #{formatOrderRef(order.id)}
      </p>

      <h1 ref={headingRef} tabIndex={-1} className="text-h2 text-balance outline-none md:text-h1">
        {HEADING[order.status]}
      </h1>

      {hasPix && order.status === "CREATED" && !awaiting ? (
        <PixPaymentBlock
          order={order}
          checking={checking}
          checked={checked}
          onCheckStatus={() => void checkStatus()}
        />
      ) : null}

      {waitingCard ? (
        <div className="flex w-full max-w-[420px] flex-col gap-4">
          <p className="type-meta">Confirmando o pagamento</p>
          <WaitBar label="Confirmando o pagamento" />
          <p className="text-small text-muted">
            A confirmação vem do processador de pagamento e costuma levar
            alguns segundos. Você pode fechar esta página: enviamos um e-mail
            quando o pagamento for aprovado.
          </p>
        </div>
      ) : null}

      {hold && order.status === "CREATED" ? (
        <HoldNotice hold={hold} looking={!gaveUp} messageRef={holdRef} />
      ) : null}

      {needsPayment ? (
        <div className="flex w-full max-w-[420px] flex-col gap-4">
          <p className="type-meta text-muted">
            {maybePaid ? "Ainda confirmando" : "Pagamento pendente"}
          </p>

          <p className="text-small text-muted">
            {maybePaid
              ? "A confirmação está demorando mais que o normal. Se você já pagou, não precisa fazer nada: enviamos um e-mail quando ela chegar. Se saiu antes de pagar, pague por aqui."
              : order.paymentUrl === null
                ? "Não foi possível abrir o pagamento quando o pedido foi criado. O pedido está guardado e as peças já saíram do estoque para você."
                : "Você voltou sem concluir o pagamento. O pedido está guardado e as peças já saíram do estoque para você."}
          </p>

          <PaymentChoice choice={payment} narrow />

          {/* Ink, not rust. §1 rations rust to four places and the recovery CTA
              it names is the stock conflict's, not this one. */}
          <Button
            type="button"
            disabled={paying || cancelling || !payment.method}
            onClick={() => void pay()}
          >
            {paying ? "Abrindo o pagamento" : "Pagar pedido"}
          </Button>

          {payError ? (
            <p role="alert" className="text-small text-clay">
              {payError}
            </p>
          ) : null}

          {maybePaid ? null : (
            <p className="text-small text-muted">Nada foi cobrado ainda.</p>
          )}
        </div>
      ) : null}

      {paid ? (
        <div className="flex w-full max-w-[420px] flex-col items-center gap-4">
          <Badge tone="moss">Pago</Badge>
          {arrival ? (
            <p className="text-body">Entrega estimada para {arrival}</p>
          ) : null}
          <p className="text-small text-muted">
            Assim que a etiqueta for postada, o código de rastreio aparece
            nesta página e no seu e-mail.
          </p>
        </div>
      ) : null}

      {order.status === "SHIPPED" ? (
        <Shipment order={order} arrival={arrival} />
      ) : null}

      {/* Whoever cancelled it: the customer or the store. */}
      {order.status === "CANCELLED" && !order.paidAt && !order.refundedAt ? (
        <p className="w-full max-w-[420px] text-small text-muted">
          Não há pagamento registrado neste pedido. Se você chegou a pagar,
          escreva para{" "}
          <a
            href={`mailto:${siteConfig.legal.contact.email}`}
            className="text-ink underline hover:text-rust"
          >
            {siteConfig.legal.contact.email}
          </a>
          .
        </p>
      ) : null}

      <OrderSummary order={order} />

      {cancelError ? (
        <p role="alert" className="w-full max-w-[420px] text-small text-clay">
          {cancelError}
        </p>
      ) : null}

      {order.status === "CREATED" && !awaiting ? (
        <CancelOrder
          mayBeCharged={mayBeCharged}
          busy={cancelling}
          disabled={paying}
          onConfirm={cancel}
        />
      ) : null}

      <Button asChild variant="secondary">
        <Link href="/minha-conta/pedidos">Ver meus pedidos</Link>
      </Button>
    </section>
  );
}

/** Cancelling has no undo, so it asks first, in place. */
function CancelOrder({
  mayBeCharged,
  busy,
  disabled,
  onConfirm,
}: {
  mayBeCharged: boolean;
  busy: boolean;
  disabled: boolean;
  onConfirm: () => Promise<void>;
}) {
  // Null until the question is asked once. After that, false means it was just
  // dismissed, and focus goes back to the button that opened it.
  const [asking, setAsking] = useState<boolean | null>(null);

  if (!asking) {
    return (
      <Button
        type="button"
        variant="ghost"
        autoFocus={asking === false}
        disabled={disabled}
        onClick={() => setAsking(true)}
      >
        Cancelar pedido
      </Button>
    );
  }

  return (
    <div
      role="group"
      aria-labelledby="cancel-order-question"
      className="flex w-full max-w-[420px] flex-col gap-4 border-t border-b border-hairline py-6"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) {
          setAsking(false);
        }
      }}
    >
      <p id="cancel-order-question" className="text-small">
        Cancelar este pedido? Não dá para desfazer.
        {mayBeCharged
          ? " Se você já pagou, não cancele: a confirmação ainda pode chegar."
          : ""}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="secondary"
          className="px-3"
          autoFocus
          disabled={busy}
          onClick={() => setAsking(false)}
        >
          Manter pedido
        </Button>
        <Button
          type="button"
          className="px-3"
          disabled={busy || disabled}
          onClick={() => void onConfirm().then(() => setAsking(false))}
        >
          {busy ? "Cancelando" : "Sim, cancelar"}
        </Button>
      </div>
    </div>
  );
}

/** Where the parcel is. A local hand-off is a real shipment with no code. */
function Shipment({
  order: { trackingCode, trackingUrl },
  arrival,
}: {
  order: Order;
  arrival: string | null;
}) {
  return (
    <div className="flex w-full max-w-[420px] flex-col items-center gap-4">
      {arrival ? (
        <p className="text-body">Entrega estimada para {arrival}</p>
      ) : null}

      {trackingCode ? (
        <p className="flex flex-col gap-1">
          <span className="type-meta text-muted">Código de rastreio</span>
          <span className="font-mono text-[16px] font-medium wrap-anywhere select-all">
            {trackingCode}
          </span>
        </p>
      ) : (
        <p className="text-small text-muted">
          Esta entrega não tem código de rastreio.
        </p>
      )}

      {trackingUrl && /^https?:\/\//i.test(trackingUrl) ? (
        <Button asChild>
          <a href={trackingUrl} rel="noreferrer">
            Acompanhar a entrega
          </a>
        </Button>
      ) : null}
    </div>
  );
}

/** Takes the place of the payment form while the API refuses a new payment. */
function HoldNotice({
  hold,
  looking,
  messageRef,
}: {
  hold: Hold;
  looking: boolean;
  messageRef: React.Ref<HTMLParagraphElement>;
}) {
  const { email } = siteConfig.legal.contact;
  const awaiting = hold.code === "PAYMENT_AWAITING_CONFIRMATION";

  return (
    <div className="flex w-full max-w-[420px] flex-col gap-4">
      <p className="type-meta">
        {awaiting ? "Confirmando o pagamento" : "Pagamento em espera"}
      </p>
      {awaiting && looking ? <WaitBar label="Confirmando o pagamento" /> : null}
      <p
        ref={messageRef}
        tabIndex={-1}
        className="text-small text-muted outline-none"
      >
        {hold.message}
      </p>
      {awaiting && looking ? null : (
        <>
          {hold.retryAfter ? (
            <p className="text-small text-muted">
              Você pode tentar de novo a partir de{" "}
              {formatLongDateTime(hold.retryAfter)}.
            </p>
          ) : null}
          <p className="text-small text-muted">
            {awaiting
              ? "Se a confirmação demorar, escreva para"
              : "Para resolver antes, escreva para"}{" "}
            <a
              href={`mailto:${email}`}
              className="text-ink underline hover:text-rust"
            >
              {email}
            </a>
            .
          </p>
        </>
      )}
    </div>
  );
}

function OrderSummary({ order }: { order: Order }) {
  // A count of lines on an order that is already frozen — not a rule, and not
  // a number the API would be better off computing.
  const pieces = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <dl className="flex w-full max-w-[420px] flex-col gap-3 border border-hairline bg-paper p-6 text-left">
      <Row label="Status">
        <span className={`type-meta ${ORDER_STATUS_CLASS[order.status]}`}>
          {ORDER_STATUS_LABEL[order.status]}
        </span>
      </Row>

      <Row label="Itens">
        <span className="font-mono font-medium">
          {pieces} {pieces === 1 ? "peça" : "peças"}
        </span>
      </Row>

      {/* The freight row has to survive a null method and a null carrier —
          the deployed table returns one option per CEP with carrier null. */}
      <Row
        label={
          order.shippingMethodName ? `Frete · ${order.shippingMethodName}` : "Frete"
        }
      >
        <span className="font-mono font-medium">
          {formatBRL(order.shippingCents)}
        </span>
      </Row>

      <div className="flex items-baseline justify-between border-t border-hairline pt-3">
        <dt className="text-h3">Total</dt>
        <dd className="font-mono text-[20px] leading-[1.2] font-medium tabular-nums">
          {formatBRL(order.totalCents)}
        </dd>
      </div>
    </dl>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="text-small flex items-center justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="shrink-0">{children}</dd>
    </div>
  );
}

function PixPaymentBlock({
  order,
  checking,
  checked,
  onCheckStatus,
}: {
  order: Order;
  checking: boolean;
  /** Whether the customer asked, and the payment had not arrived. */
  checked: boolean;
  onCheckStatus: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!order.pixPayload) return;
    try {
      await navigator.clipboard.writeText(order.pixPayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      const el = document.createElement("textarea");
      el.value = order.pixPayload;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  }

  const qrSrc = order.pixQrCode
    ? order.pixQrCode.startsWith("data:")
      ? order.pixQrCode
      : `data:image/png;base64,${order.pixQrCode}`
    : null;

  return (
    <div className="flex w-full max-w-[460px] flex-col gap-6 border border-hairline bg-paper p-6 text-left">
      <div className="order-1 flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
        <div>
          <h2 className="font-mono text-[14px] font-semibold tracking-wider uppercase">
            Pagamento via PIX
          </h2>
          <p className="type-meta text-muted">Aprovação imediata</p>
        </div>
        <Badge tone="rust">Aguardando pagamento</Badge>
      </div>

      {qrSrc && (
        <div className="order-3 flex flex-col items-center gap-2 py-2 md:order-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrSrc}
            alt="QR Code PIX"
            width={192}
            height={192}
            className="size-48 border border-hairline bg-paper p-2"
          />
          <p className="text-small text-muted text-center">
            Aponte a câmera do aplicativo do seu banco para o QR Code
          </p>
        </div>
      )}

      {order.pixPayload && (
        // First on a phone, which cannot point its camera at its own screen.
        <div className="order-2 flex flex-col gap-2 md:order-3">
          <Label htmlFor="pix-code">Código Copia e Cola</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="pix-code"
              type="text"
              readOnly
              value={order.pixPayload}
              className="bg-warm font-mono text-[12px] text-muted sm:flex-1"
              onClick={(event) => event.currentTarget.select()}
            />
            <Button type="button" onClick={() => void handleCopy()}>
              {copied ? "Copiado" : "Copiar código PIX"}
            </Button>
          </div>
          <p role="status" className="sr-only">
            {copied ? "Código PIX copiado" : ""}
          </p>
        </div>
      )}

      <div className="order-4 flex flex-col gap-2 border-t border-hairline pt-4 text-small text-muted">
        <p className="font-medium text-ink">Como pagar:</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Abra o aplicativo do seu banco</li>
          <li>Selecione a opção de pagar com PIX (QR Code ou Copia e Cola)</li>
          <li>Confirme o valor e autorize a transferência</li>
        </ol>
      </div>

      <div className="order-5 flex flex-col items-center gap-2 border-t border-hairline pt-4">
        <Button
          type="button"
          variant="secondary"
          disabled={checking}
          onClick={onCheckStatus}
          className="w-full"
        >
          {checking ? "Verificando" : "Já fiz o pagamento (verificar)"}
        </Button>

        <p role="status" className="text-small text-muted text-center">
          {checked
            ? "Ainda sem confirmação. Ela é automática e chega também por e-mail."
            : "A confirmação é automática e costuma levar poucos segundos."}
        </p>
      </div>
    </div>
  );
}

