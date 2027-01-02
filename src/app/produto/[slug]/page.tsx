import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PhotoBlock } from "@/components/photo-block";
import { ProductTile } from "@/components/product-tile";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { TextLink } from "@/components/text-link";
import { nullWhenDown } from "@/lib/api/unavailable";
import { peekCart } from "@/lib/cart";
import { hasSession } from "@/lib/auth/session";
import { formatBRL } from "@/lib/format";
import { getProduct, listProducts, type Product } from "@/lib/catalog";
import { toneFor, type Tone } from "@/lib/product-tone";

import { AddToBag } from "./add-to-bag";

const RELATED_COUNT = 4;

/**
 * Care copy is store-level rather than per-product: the API carries one
 * free-text `description` and a weight, and nothing structured. See the note on
 * the specs table below.
 */
const CARE =
  "Lavar à máquina em água fria, secar à sombra, não usar alvejante";

export async function generateMetadata(
  props: PageProps<"/produto/[slug]">,
): Promise<Metadata> {
  const { slug } = await props.params;
  const product = await getProduct(slug);

  if (!product) {
    return { title: "Página não encontrada" };
  }

  return {
    title: product.name,
    description: product.description ?? undefined,
  };
}

/** Página de detalhes do produto (PDP). */
export default async function ProductPage(
  props: PageProps<"/produto/[slug]">,
) {
  const { slug } = await props.params;
  const product = await getProduct(slug);

  if (!product) {
    // 404 here means "no such piece, or it is not ACTIVE" — the backend
    // answers both identically so that probing slugs cannot reveal an
    // unreleased product.
    notFound();
  }

  const category = product.categories[0];
  const [related, cart, signedIn] = await Promise.all([
    findRelated(product),
    peekCart(),
    hasSession(),
  ]);
  // A visitor with no session has nothing in a bag. For anyone else, no cart
  // means it could not be read, which is not the same as empty.
  const inBag =
    !cart && signedIn
      ? null
      : Object.fromEntries(
          (cart?.items ?? []).map((item) => [item.variantId, item.quantity]),
        );

  return (
    <>
      <SiteHeader />

      <main
        id="conteudo"
        tabIndex={-1}
        className="flex flex-1 flex-col"
      >
        <nav
          aria-label="Trilha"
          className="type-meta border-b border-hairline px-6 py-5 text-muted md:px-12 lg:px-24"
        >
          <TextLink href="/catalogo" className="inline-block py-1">
            Catálogo
          </TextLink>
          {category ? (
            <>
              {" / "}
              <TextLink
                href={`/catalogo?categoria=${category.slug}`}
                className="inline-block py-1"
              >
                {category.name}
              </TextLink>
            </>
          ) : null}
          {" / "}
          <span className="text-ink">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 items-start gap-x-8 gap-y-6 px-6 py-6 md:grid-cols-2 md:px-12 md:py-12 lg:grid-cols-[7fr_5fr] lg:gap-x-16 lg:px-24 lg:py-16">
          <PhotoStack product={product} />

          <div className="flex flex-col gap-8 max-md:order-2 max-md:pb-6 md:sticky md:top-12 lg:top-24">
            <div className="flex flex-col gap-4">
              <h1 className="text-h2 wrap-break-word lg:text-h1">{product.name}</h1>
              <p className="type-price">{formatBRL(product.priceCents)}</p>
            </div>

            {product.description ? (
              <p className="text-body">{product.description}</p>
            ) : null}

            <AddToBag
              variants={product.variants}
              stockQuantity={product.stockQuantity}
              inBag={inBag}
            />

            <SpecTable product={product} categoryName={category?.name} />
          </div>
        </div>

        {related.length > 0 ? (
          <section className="flex flex-col gap-8 px-6 pb-24 md:px-12 lg:px-24">
            <h2 className="text-h3 border-b border-hairline pb-4 md:text-h2">
              Você também pode gostar
            </h2>
            <div className="grid grid-cols-2 gap-x-6 gap-y-12 lg:grid-cols-4">
              {related.map((item) => (
                <ProductTile
                  key={item.id}
                  slug={item.slug}
                  name={item.name}
                  priceCents={item.priceCents}
                  stockQuantity={item.stockQuantity}
                  imageUrls={item.imageUrls}
                  sizes="(min-width: 1024px) 22vw, 50vw"
                  showBadge={false}
                />
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <SiteFooter />
    </>
  );
}

/**
 * Three stacked images, not a carousel (§3).
 *
 * The stack is always three: the piece's photos fill it from the top, and a
 * position with no photo keeps its tone block. On a phone the first image sits
 * above the name and the button, and the other two come after them, so the
 * price is not three screens away.
 */
function PhotoStack({ product }: { product: Product }) {
  const positions: { caption: string; tone: Tone }[] = [
    { caption: "frente", tone: toneFor(product.slug) },
    { caption: "detalhe", tone: "bone" },
    { caption: "peça vestida", tone: "ink-wash" },
  ];

  return (
    <div className="flex flex-col gap-6 max-md:contents">
      {positions.map(({ caption, tone }, index) => (
        <PhotoBlock
          key={caption}
          src={product.imageUrls[index]}
          // The panel does not say what each photo shows, so neither does this.
          alt={`${product.name}, foto ${index + 1}`}
          sizes="(min-width: 768px) 45vw, 100vw"
          preload={index === 0}
          tone={tone}
          label={`${product.name} · ${caption}`}
          className={index === 0 ? "max-md:order-1" : "max-md:order-3"}
        />
      ))}
    </div>
  );
}

/**
 * Tabela de especificações técnicas do produto (peso, cuidados, etc.).
 *
 * `weightGrams` é um dado real estruturado da API. Informações de composição
 * e modelagem constam na descrição textual do produto.
 */
function SpecTable({
  product,
  categoryName,
}: {
  product: Product;
  categoryName?: string;
}) {
  const rows = [
    ...(categoryName ? [{ key: "Categoria", value: categoryName }] : []),
    ...(product.weightGrams !== null
      ? [{ key: "Peso", value: `${product.weightGrams} g` }]
      : []),
    { key: "Cuidados", value: CARE },
  ];

  return (
    <dl className="border-t border-hairline">
      {rows.map((row) => (
        <div
          key={row.key}
          className="grid grid-cols-[1fr_2fr] gap-6 border-b border-hairline py-4"
        >
          <dt className="type-meta text-muted">{row.key}</dt>
          <dd className="text-small">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Four more from the same category. The API has no recommendation engine and
 * inventing one here would be a rule this store owns that no other store could
 * reuse — same category is the honest, boring answer, and it is one query.
 */
async function findRelated(product: Product): Promise<Product[]> {
  const category = product.categories[0];

  if (!category) {
    return [];
  }

  const page = await nullWhenDown(
    listProducts({ category: category.slug, perPage: RELATED_COUNT + 1 }),
  );

  return (page?.items ?? [])
    .filter((item) => item.id !== product.id)
    .slice(0, RELATED_COUNT);
}
