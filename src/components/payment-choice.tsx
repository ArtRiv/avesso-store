"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch, problemDetails, problemMessage } from "@/lib/api/browser";
import {
  bareDocument,
  formatDocument,
  isBuyerDocument,
} from "@/lib/buyer-document";
import {
  PAYMENT_COPY,
  type PaymentFields,
  type PaymentMethod,
  type PaymentMethods,
} from "@/lib/payment";
import { cn } from "@/lib/utils";

const INVALID_DOCUMENT = "Este número não é válido. Confira os dígitos.";

/**
 * How the customer pays, for the checkout and for paying an order again.
 *
 * `offered` is null when the methods could not be read. The document lives
 * only in this state: it is never stored, and leaves in the request body.
 */
export function usePaymentChoice(
  initial: PaymentMethods | null,
  preferred?: PaymentMethod | null,
) {
  const [offered, setOffered] = useState(initial);
  const [method, setMethod] = useState(() => firstOf(initial, preferred));
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [document, setDocument] = useState("");
  const [documentError, setDocumentError] = useState<string | null>(null);
  /** A method the API asked a document for without having listed it. */
  const [askedFor, setAskedFor] = useState<PaymentMethod | null>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const documentRef = useRef<HTMLInputElement>(null);

  const needsDocument =
    method !== null &&
    (method === askedFor ||
      (offered?.requiresBuyerDocument.includes(method) ?? false));

  async function load(): Promise<PaymentMethods | null> {
    setLoading(true);

    try {
      const response = await apiFetch("/api/payments/methods");
      const fresh = response.ok
        ? ((await response.json()) as PaymentMethods)
        : null;

      show(fresh);

      return fresh;
    } catch {
      show(null);

      return null;
    } finally {
      setLoading(false);
    }
  }

  /** The list can lose the method that was picked while it loaded. */
  function show(fresh: PaymentMethods | null) {
    setOffered(fresh);
    setMethod((current) =>
      current && fresh?.methods.includes(current) ? current : null,
    );
  }

  async function retry() {
    const fresh = await load();

    setNotice(null);
    setMethod(firstOf(fresh, preferred));

    // The button that was pressed gives way to the methods.
    if (fresh?.methods.length) {
      groupRef.current?.focus();
    }
  }

  function select(next: PaymentMethod) {
    setMethod(next);
    setNotice(null);
    setDocumentError(null);
  }

  function typeDocument(next: string) {
    setDocument(next);
    setDocumentError(null);
  }

  function checkDocument() {
    if (document !== "" && !isBuyerDocument(bareDocument(document))) {
      setDocumentError(INVALID_DOCUMENT);
    }
  }

  /** What to send, or null when something is missing and the field says what. */
  function read(): (PaymentFields & { paymentMethod: PaymentMethod }) | null {
    if (!method) {
      return null;
    }

    if (!needsDocument) {
      return { paymentMethod: method };
    }

    const bare = bareDocument(document);

    if (!isBuyerDocument(bare)) {
      setDocumentError(bare === "" ? "Informe o CPF ou CNPJ." : INVALID_DOCUMENT);
      documentRef.current?.focus();

      return null;
    }

    return { paymentMethod: method, buyerDocument: bare };
  }

  /**
   * Answers the refusals that are about the payment itself. False leaves the
   * response, unread, to the caller.
   */
  async function refused(
    response: Response,
    sent: PaymentMethod,
  ): Promise<boolean> {
    const { code } = await problemDetails(response);

    if (code === "PAYMENT_METHOD_UNAVAILABLE") {
      setNotice(await problemMessage(response));
      setMethod(null);
      groupRef.current?.focus();
      await load();

      return true;
    }

    if (code === "BUYER_DOCUMENT_REQUIRED") {
      const message = await problemMessage(response);

      // The field may not be on screen yet, and it has to be to take the focus.
      flushSync(() => {
        setMethod(sent);
        setAskedFor(sent);
        setDocumentError(message);
      });
      documentRef.current?.focus();

      return true;
    }

    return false;
  }

  /** Once the request it was typed for went through. */
  function forgetDocument() {
    setDocument("");
    setDocumentError(null);
  }

  return {
    offered,
    method,
    loading,
    notice,
    needsDocument,
    document,
    documentError,
    groupRef,
    documentRef,
    retry,
    select,
    typeDocument,
    checkDocument,
    forgetDocument,
    read,
    refused,
  };
}

function firstOf(
  offered: PaymentMethods | null,
  preferred: PaymentMethod | null | undefined,
): PaymentMethod | null {
  const methods = offered?.methods ?? [];

  return preferred && methods.includes(preferred)
    ? preferred
    : (methods[0] ?? null);
}

export function PaymentChoice({
  choice: {
    offered,
    method,
    loading,
    notice,
    needsDocument,
    document,
    documentError,
    groupRef,
    documentRef,
    retry,
    select,
    typeDocument,
    checkDocument,
  },
  narrow = false,
}: {
  choice: ReturnType<typeof usePaymentChoice>;
  /** One method per row and no explanation below, for the order page. */
  narrow?: boolean;
}) {
  const methods = offered?.methods ?? [];

  return (
    <div
      ref={groupRef}
      role="group"
      aria-label="Forma de pagamento"
      tabIndex={-1}
      className="flex flex-col gap-4 text-left outline-none"
    >
      {methods.length === 0 ? (
        <div className="flex flex-col items-start gap-4">
          <p role="status" className="text-small text-clay">
            {offered
              ? "Nenhuma forma de pagamento está disponível agora. Tente de novo mais tarde."
              : "Não conseguimos carregar as formas de pagamento."}
          </p>
          <Button
            type="button"
            variant="secondary"
            aria-disabled={loading}
            onClick={() => {
              if (!loading) {
                void retry();
              }
            }}
          >
            {loading ? "Carregando" : "Tentar de novo"}
          </Button>
        </div>
      ) : (
        <>
          {notice ? (
            <p role="alert" className="text-small text-clay">
              {notice}
            </p>
          ) : null}

          <div className={cn("grid gap-3", !narrow && "sm:grid-cols-2")}>
            {methods.map((option) => (
              <MethodButton
                key={option}
                method={option}
                selected={option === method}
                onSelect={() => select(option)}
              />
            ))}
          </div>
        </>
      )}

      {methods.length > 0 && method && !narrow ? (
        <p className="border border-hairline bg-paper/50 p-4 text-small text-muted">
          {PAYMENT_COPY[method].next}
        </p>
      ) : null}

      {methods.length > 0 && needsDocument ? (
        <div className="flex max-w-[360px] flex-col gap-2">
          <Label htmlFor="buyer-document">CPF ou CNPJ</Label>
          <Input
            ref={documentRef}
            id="buyer-document"
            // Letters are valid in a CNPJ, so not a numeric keypad.
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className="font-mono"
            value={document}
            aria-invalid={documentError !== null}
            aria-describedby={
              documentError
                ? "buyer-document-error buyer-document-why"
                : "buyer-document-why"
            }
            onChange={(event) => {
              const field = event.currentTarget;
              const before = bareDocument(
                field.value.slice(0, field.selectionStart ?? undefined),
              ).length;

              // React moves the caret to the end when the mask changes the text.
              flushSync(() => typeDocument(formatDocument(field.value)));
              const caret = caretAfter(field.value, before);
              field.setSelectionRange(caret, caret);
            }}
            onBlur={checkDocument}
          />
          {documentError ? (
            <p
              id="buyer-document-error"
              role="alert"
              className="text-small text-clay"
            >
              {documentError}
            </p>
          ) : null}
          <p id="buyer-document-why" className="text-small text-muted">
            O processador do pagamento exige para emitir a cobrança.
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Where the caret goes to have `count` letters and digits behind it. */
function caretAfter(shown: string, count: number): number {
  let caret = 0;

  for (let seen = 0; seen < count && caret < shown.length; caret += 1) {
    if (/[0-9A-Z]/.test(shown[caret] ?? "")) {
      seen += 1;
    }
  }

  return caret;
}

function MethodButton({
  method,
  selected,
  onSelect,
}: {
  method: PaymentMethod;
  selected: boolean;
  onSelect: () => void;
}) {
  const { label, tag, about } = PAYMENT_COPY[method];

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex cursor-pointer flex-col gap-2 border p-5 text-left transition-colors",
        "outline-none focus-visible:outline-1 focus-visible:outline-ink focus-visible:outline-offset-2",
        selected
          ? "border-ink bg-paper"
          : "border-hairline bg-transparent hover:border-ink/40",
      )}
      aria-pressed={selected}
    >
      <span className="flex items-center justify-between">
        <span className="font-mono text-[14px] font-semibold tracking-wider uppercase">
          {label}
        </span>
        {selected ? <span className="size-2 rounded-full bg-ink" /> : null}
      </span>
      <span className="type-meta text-muted">{tag}</span>
      <span className="text-small text-muted">{about}</span>
    </button>
  );
}
