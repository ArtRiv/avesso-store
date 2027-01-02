"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { apiFetch, problemMessage, SessionEndedError } from "@/lib/api/browser";
import { TrashIcon } from "@/components/admin-icons";
import { ProductImage } from "@/components/product-image";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatBRL } from "@/lib/format";
import type { ProductPhotos } from "@/lib/product-photos";
import type { components } from "@/lib/api/schema";

type Cart = components["schemas"]["CartResponse"];
type CartItem = components["schemas"]["CartItemResponse"];

/**
 * Tela da sacola de compras.
 *
 * Exibe a lista de itens com stepper de quantidade, remoção por linha e
 * resumo com subtotal. Todos os valores numéricos são derivados da resposta
 * da API (`itemsSubtotalCents`, `itemCount`).
 */
export function CartView({
  initialCart,
  photos,
}: {
  initialCart: Cart;
  photos: ProductPhotos;
}) {
  const router = useRouter();
  const [cart, setCart] = useState(initialCart);
  const [busyVariantId, setBusyVariantId] = useState<string | null>(null);
  const [emptying, setEmptying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [leaving, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);

  function show(next: Cart) {
    if (next.items.length === 0) {
      setNotice("Sua sacola está vazia.");
      // Quando a sacola esvazia, atualiza via transição para renderizar
      // a tela de sacola vazia do servidor sem piscar.
      startTransition(() => {
        router.refresh();
      });

      return;
    }

    setCart(next);
    // The header's count is rendered on the server.
    router.refresh();
  }

  function fail(caught: unknown) {
    if (caught instanceof SessionEndedError) {
      router.push(`/entrar?next=${encodeURIComponent("/sacola")}`);

      return;
    }

    setError("Não conseguimos falar com o servidor. Tente de novo.");
  }

  /** True when the change went through. */
  async function mutate(
    variantId: string,
    init: RequestInit,
  ): Promise<boolean> {
    setBusyVariantId(variantId);
    setError(null);

    try {
      const response = await apiFetch(`/api/cart/items/${variantId}`, init);

      if (!response.ok) {
        setError(await problemMessage(response));

        return false;
      }

      show((await response.json()) as Cart);

      return true;
    } catch (caught) {
      fail(caught);

      return false;
    } finally {
      setBusyVariantId(null);
    }
  }

  function setQuantity(variantId: string, quantity: number) {
    void mutate(variantId, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ quantity }),
    });
  }

  async function remove({ variantId, product, variant }: CartItem) {
    setNotice("");

    if (await mutate(variantId, { method: "DELETE" })) {
      // An empty bag has its own sentence, set by `show`.
      setNotice(
        (current) =>
          current || `${product.name}, tamanho ${variant.label}, saiu da sacola.`,
      );
      // The button that was pressed left with the line.
      heading.current?.focus();
    }
  }

  /**
   * One request per line, because the API has no route that empties a bag — and
   * one after the other, so that the last answer is the state of the bag and a
   * failure halfway leaves on screen exactly what is still in it.
   */
  async function empty() {
    setEmptying(true);
    setError(null);

    let latest: Cart | null = null;

    try {
      for (const { variantId } of cart.items) {
        const response = await apiFetch(`/api/cart/items/${variantId}`, {
          method: "DELETE",
        });

        if (response.ok) {
          latest = (await response.json()) as Cart;
        } else if (response.status !== 404) {
          // A 404 is a line another tab already removed, which is the goal.
          setError(await problemMessage(response));
          break;
        }
      }
    } catch (caught) {
      fail(caught);
    }

    if (latest) {
      show(latest);
    } else {
      router.refresh();
    }

    setEmptying(false);
    heading.current?.focus();
  }

  return (
    <section className="grid grid-cols-1 items-start gap-12 px-6 py-12 md:px-12 lg:grid-cols-[8fr_4fr] lg:gap-16 lg:px-24 lg:py-16">
      <div className="flex flex-col gap-8">
        <div className="flex items-baseline gap-4">
          <h1 ref={heading} tabIndex={-1} className="text-h1 outline-none">
            Sua sacola
          </h1>
          <p className="type-meta text-muted">
            {cart.itemCount} {cart.itemCount === 1 ? "peça" : "peças"}
          </p>
        </div>

        <div className="border-t border-hairline">
          {cart.items.map((item) => (
            <CartRow
              key={item.variantId}
              item={item}
              imageUrls={photos[item.product.id]}
              busy={busyVariantId === item.variantId || emptying || leaving}
              onSetQuantity={setQuantity}
              onRemove={() => void remove(item)}
            />
          ))}
        </div>

        <p role="status" className="sr-only">
          {notice}
        </p>

        {error ? (
          <p role="alert" className="text-small text-clay">
            {error}
          </p>
        ) : null}

        <Button asChild variant="secondary" className="self-start">
          <Link href="/catalogo">Continuar comprando</Link>
        </Button>
      </div>

      <aside className="flex flex-col gap-6 border border-hairline bg-paper p-6 md:p-8 lg:sticky lg:top-24">
        <h2 className="type-meta text-muted">Resumo</h2>

        <div className="flex items-baseline justify-between">
          <span className="text-body">Subtotal</span>
          <span className="type-price">
            {formatBRL(cart.itemsSubtotalCents)}
          </span>
        </div>

        <div className="text-small flex items-baseline justify-between text-muted">
          <span>Frete</span>
          <span>calculado no checkout</span>
        </div>

        <div className="flex items-baseline justify-between border-t border-hairline pt-6">
          <span className="text-h3">Total</span>
          <span className="font-mono text-[20px] leading-[1.2] font-medium tabular-nums">
            {formatBRL(cart.itemsSubtotalCents)}
          </span>
        </div>

        <Button asChild>
          <Link href="/checkout">Ir para o checkout</Link>
        </Button>

        <EmptyBagControl
          itemCount={cart.itemCount}
          busy={emptying || leaving}
          onConfirm={() => void empty()}
        />

        <p className="text-small text-muted">
          O estoque não é reservado. A peça sai da sacola se acabar antes do
          pagamento.
        </p>
      </aside>
    </section>
  );
}

function CartRow({
  item,
  imageUrls,
  busy,
  onSetQuantity,
  onRemove,
}: {
  item: CartItem;
  imageUrls: readonly string[] | undefined;
  busy: boolean;
  onSetQuantity: (variantId: string, quantity: number) => void;
  onRemove: () => void;
}) {
  const { product, variant, quantity, variantId } = item;

  return (
    <div
      className={cn(
        "grid items-center border-b border-hairline py-6",
        // On a phone the piece takes the first two lines, and the stepper and
        // the line total share the third.
        "max-md:grid-cols-[64px_1fr_auto] max-md:gap-x-4 max-md:gap-y-3",
        "md:grid-cols-[64px_1fr_100px_120px_110px] md:gap-6",
        busy && "opacity-60",
      )}
    >
      <ProductImage
        slug={product.slug}
        name={product.name}
        imageUrls={imageUrls}
        sizes="64px"
        showLabel={false}
        className="w-16 self-start max-md:row-span-3 md:self-center"
      />

      <div className="flex flex-col gap-2 max-md:col-span-2">
        <Link href={`/produto/${product.slug}`} className="text-body hover:text-rust">
          {product.name}
        </Link>

        <p className="type-meta text-muted">
          Tamanho {variant.label}
          <span aria-hidden> · </span>
          <button
            type="button"
            disabled={busy}
            onClick={onRemove}
            aria-label={`Remover ${product.name}, tamanho ${variant.label}`}
            className="type-meta text-muted hover:text-rust disabled:pointer-events-none"
          >
            Remover
          </button>
        </p>

        <LineNote item={item} />
      </div>

      <span className="type-price text-muted max-md:col-span-2">
        {formatBRL(product.priceCents)}
      </span>

      <Stepper
        quantity={quantity}
        max={variant.stockQuantity}
        busy={busy}
        removeLabel={`Tirar ${product.name}, tamanho ${variant.label}, da sacola`}
        onChange={(next) => onSetQuantity(variantId, next)}
        onRemove={onRemove}
      />

      {/* The one multiplication on this screen. A line's own total is not
          broken out by the API, and unit × quantity is the definition of it
          rather than a policy — the money that decides anything (subtotal,
          freight, order total) is still the server's. */}
      <span className="type-price text-right">
        {formatBRL(product.priceCents * quantity)}
      </span>
    </div>
  );
}

/**
 * Nota informativa da linha (estoque insuficiente, produto esgotado ou inativo).
 */
function LineNote({ item }: { item: CartItem }) {
  const note =
    item.product.status !== "ACTIVE"
      ? "Esta peça saiu do catálogo. Remova para finalizar o pedido."
      : item.variant.stockQuantity <= 0
        ? "Este tamanho esgotou. Remova para finalizar o pedido."
        : item.variant.stockQuantity < item.quantity
          ? `Restam ${item.variant.stockQuantity} neste tamanho. Ajuste a quantidade para finalizar.`
          : null;

  if (!note) {
    return null;
  }

  return <p className="text-small text-clay">{note}</p>;
}

/**
 * Controle de incremento/decremento de quantidade (`− N +`).
 * Com uma unidade só, o `−` dá lugar à lixeira e tira a linha da sacola.
 */
function Stepper({
  quantity,
  max,
  busy,
  removeLabel,
  onChange,
  onRemove,
}: {
  quantity: number;
  max: number;
  busy: boolean;
  removeLabel: string;
  onChange: (quantity: number) => void;
  onRemove: () => void;
}) {
  const last = quantity <= 1;

  return (
    <div className="flex h-10 w-30 border border-hairline">
      <StepperButton
        label={last ? removeLabel : "Diminuir a quantidade"}
        disabled={busy}
        onClick={last ? onRemove : () => onChange(quantity - 1)}
        className="border-r border-hairline"
      >
        {last ? <TrashIcon /> : "−"}
      </StepperButton>

      <span
        aria-live="polite"
        className="flex flex-1 items-center justify-center font-mono text-[16px] leading-none font-medium tabular-nums"
      >
        {quantity}
      </span>

      <StepperButton
        label="Aumentar a quantidade"
        disabled={busy || quantity >= max}
        onClick={() => onChange(quantity + 1)}
        className="border-l border-hairline"
      >
        +
      </StepperButton>
    </div>
  );
}

/**
 * `aria-disabled` rather than `disabled`: these go off and on around every
 * request, and a button the browser disables loses the keyboard's place.
 */
function StepperButton({
  label,
  disabled,
  onClick,
  className,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={disabled}
      onClick={disabled ? undefined : onClick}
      className={cn(
        "flex flex-1 items-center justify-center font-mono text-[16px] leading-none",
        "hover:text-rust aria-disabled:pointer-events-none aria-disabled:text-hairline",
        className,
      )}
    >
      {children}
    </button>
  );
}

/**
 * Emptying has no undo, so it asks first — in place, without a modal, like the
 * rest of this store.
 */
function EmptyBagControl({
  itemCount,
  busy,
  onConfirm,
}: {
  itemCount: number;
  busy: boolean;
  onConfirm: () => void;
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
        onClick={() => setAsking(true)}
      >
        Esvaziar sacola
      </Button>
    );
  }

  return (
    <div
      role="group"
      aria-labelledby="empty-bag-question"
      className="flex flex-col gap-4 border-t border-b border-hairline py-6"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) {
          setAsking(false);
        }
      }}
    >
      <p id="empty-bag-question" className="text-small">
        {itemCount === 1
          ? "Tirar a peça da sacola?"
          : `Tirar as ${itemCount} peças da sacola?`}{" "}
        Não dá para desfazer.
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
          Manter
        </Button>
        <Button
          type="button"
          className="px-3"
          disabled={busy}
          onClick={onConfirm}
        >
          {busy ? "Esvaziando" : "Esvaziar"}
        </Button>
      </div>
    </div>
  );
}
