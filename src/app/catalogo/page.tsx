import type { Metadata } from "next";

import {
  FilterLink,
  FilterNavigationProvider,
  FilterResults,
  FilterWaitBar,
} from "@/components/filter-navigation";
import { CatalogUnavailable } from "@/components/catalog-unavailable";
import { ProductTile } from "@/components/product-tile";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { nullWhenDown } from "@/lib/api/unavailable";
import { cn } from "@/lib/utils";
import {
  countProducts,
  listCategories,
  listNavigation,
  listProducts,
} from "@/lib/catalog";
import {
  bandBounds,
  catalogHref,
  parseFilters,
  PER_PAGE,
  PRICE_BANDS,
  toProductQuery,
  type CatalogFilters,
} from "@/lib/catalog-filters";

import { CatalogControls } from "./catalog-controls";
import { FilterDisclosure } from "./filter-disclosure";
import { FilterRail } from "./filter-rail";

/** Named after the category on screen, so a tab and a saved link say which. */
export async function generateMetadata(
  props: PageProps<"/catalogo">,
): Promise<Metadata> {
  const { category } = parseFilters(await props.searchParams);
  const shown = (await listNavigation()).find(({ slug }) => slug === category);

  return {
    title: shown?.name ?? "Catálogo",
    description:
      "As doze peças da AVESSO: camisetas, moletons, calças e acessórios.",
  };
}

/**
 * Página do catálogo de produtos.
 * Filtros, ordenação e paginação são aplicados via parâmetros de busca e repassados à API.
 */
export default async function CatalogPage(props: PageProps<"/catalogo">) {
  const filters = parseFilters(await props.searchParams);

  const catalog = await nullWhenDown(readCatalog(filters));

  if (!catalog) {
    return (
      <>
        <SiteHeader />
        <main
          id="conteudo"
          tabIndex={-1}
          className="flex flex-1 flex-col gap-12 px-6 pt-12 pb-24 md:px-12 lg:px-24 lg:pt-16"
        >
          <h1 className="text-h2 md:text-h1">Catálogo</h1>
          <CatalogUnavailable />
        </main>
        <SiteFooter />
      </>
    );
  }

  const { page, scopedCategories, totalCount, bandCounts } = catalog;
  const lastPage = Math.max(1, Math.ceil(page.total / PER_PAGE));

  return (
    <>
      <SiteHeader />

      <main
        id="conteudo"
        tabIndex={-1}
        className="flex flex-1 flex-col"
      >
        <FilterNavigationProvider>
          <div className="flex flex-col gap-8 px-6 pt-8 md:px-12 md:pt-12 lg:px-24 lg:pt-16">
            <h1 className="text-h2 md:text-h1">Catálogo</h1>

            <div className="flex flex-col gap-4 border-t border-b border-hairline py-4 lg:flex-row lg:items-center lg:justify-between">
              <p role="status" className="type-meta">
                {page.total} {page.total === 1 ? "peça" : "peças"}
              </p>
              <CatalogControls filters={filters} />
            </div>
          </div>

          <FilterWaitBar
            label="Atualizando as peças"
            // Over the hairline under the controls, not below it.
            className="-mt-px mx-6 md:mx-12 lg:mx-24"
          />

          <div className="grid grid-cols-1 gap-8 px-6 pt-4 pb-24 md:px-12 lg:grid-cols-[3fr_9fr] lg:gap-16 lg:px-24 lg:pt-12">
            <FilterDisclosure summary={chosenFilters(filters, scopedCategories)}>
              <FilterRail
                filters={filters}
                categories={scopedCategories}
                totalCount={totalCount}
                bandCounts={bandCounts}
              />
            </FilterDisclosure>

            <FilterResults className="flex flex-col gap-16">
              {page.items.length > 0 ? (
                <div className="grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-3 lg:grid-cols-4">
                  {page.items.map((product) => (
                    <ProductTile
                      key={product.id}
                      slug={product.slug}
                      name={product.name}
                      priceCents={product.priceCents}
                      stockQuantity={product.stockQuantity}
                      imageUrls={product.imageUrls}
                      sizes="(min-width: 1024px) 16vw, (min-width: 768px) 30vw, 50vw"
                    />
                  ))}
                </div>
              ) : (
                <EmptyResult filters={filters} />
              )}

              {page.total > 0 ? (
                <Pagination filters={filters} page={filters.page} lastPage={lastPage} />
              ) : null}
            </FilterResults>
          </div>
        </FilterNavigationProvider>
      </main>

      <SiteFooter />
    </>
  );
}

/** `Camisetas · até R$ 149,90`, or what the catalogue shows with no filter. */
function chosenFilters(
  filters: CatalogFilters,
  categories: readonly { name: string; slug: string }[],
): string {
  const chosen = [
    categories.find(({ slug }) => slug === filters.category)?.name,
    PRICE_BANDS.find(({ value }) => value === filters.band)?.label,
  ].filter(Boolean);

  return chosen.join(" · ") || "Todas as peças";
}

/** Everything the screen counts and lists. It is shown whole or not at all. */
async function readCatalog(filters: CatalogFilters) {
  const [page, categories, totalCount, bandCounts] = await Promise.all([
    listProducts(toProductQuery(filters)),
    listCategories(),
    // "Todas as peças" has to agree with the grid, so it is counted with the
    // price band applied and only the category dropped.
    countProducts({ ...toProductQuery(filters), category: undefined }),
    countBands(filters),
  ]);

  return {
    page,
    totalCount,
    bandCounts,
    scopedCategories: await scopeCategoryCounts(filters, categories),
  };
}

function EmptyResult({ filters }: { filters: CatalogFilters }) {
  return (
    <div className="flex flex-col items-start gap-4 border-t border-hairline pt-12">
      <p className="text-h3">Nenhuma peça com esses filtros</p>
      <p className="text-body max-w-[480px] text-muted">
        {filters.search
          ? `Não encontramos nada para “${filters.search}”. A busca olha só o nome da peça.`
          : "Nenhuma peça se encaixa nessa combinação de categoria e faixa de preço."}
      </p>
      <FilterLink
        href="/catalogo"
        className="type-meta py-2 text-rust hover:underline"
      >
        Ver as doze peças
      </FilterLink>
    </div>
  );
}

/**
 * Paginação com navegação entre páginas anterior, numeradas e próxima.
 */
function Pagination({
  filters,
  page,
  lastPage,
}: {
  filters: CatalogFilters;
  page: number;
  lastPage: number;
}) {
  const pages = Array.from({ length: lastPage }, (_, index) => index + 1);

  return (
    <nav
      aria-label="Páginas"
      className="type-meta flex items-center justify-between border-t border-hairline pt-6"
    >
      <Step
        href={catalogHref(filters, { page: page - 1 })}
        enabled={page > 1}
        label="Anterior"
      />

      <ul className="flex flex-wrap justify-center gap-2">
        {pages.map((number) => (
          <li key={number}>
            <FilterLink
              href={catalogHref(filters, { page: number })}
              aria-current={number === page ? "page" : undefined}
              className={cn(
                "flex size-8 items-center justify-center border",
                number === page
                  ? "border-ink"
                  : "border-transparent text-muted hover:text-rust",
              )}
            >
              {number}
            </FilterLink>
          </li>
        ))}
      </ul>

      <Step
        href={catalogHref(filters, { page: page + 1 })}
        enabled={page < lastPage}
        label="Próxima"
      />
    </nav>
  );
}

function Step({
  href,
  enabled,
  label,
}: {
  href: string;
  enabled: boolean;
  label: string;
}) {
  if (!enabled) {
    return <span className="text-muted">{label}</span>;
  }

  return (
    <FilterLink href={href} className="py-2 hover:text-rust">
      {label}
    </FilterLink>
  );
}

/**
 * One `total` per band, from the API, with the active category applied.
 *
 * Four requests rather than one reduce over the page, because a count computed
 * here would only describe the twelve rows already fetched — it would say "2"
 * beside a band on page one and something else on page two. And scoping them to
 * the chosen category is what keeps a count honest: a band labelled 4 that
 * returns 1 when clicked is worse than no count at all.
 */
async function countBands(
  filters: CatalogFilters,
): Promise<Record<string, number>> {
  const counts = await Promise.all(
    PRICE_BANDS.map(async (band) => {
      const total = await countProducts({
        ...(filters.category ? { category: filters.category } : {}),
        ...(filters.search ? { search: filters.search } : {}),
        ...bandBounds(band.value),
      });

      return [band.value, total] as const;
    }),
  );

  return Object.fromEntries(counts);
}

/**
 * Category counts, scoped to the active price band.
 *
 * `productCount` on `GET /categories` counts the whole category, which is right
 * until a band is chosen — then it would advertise five camisetas inside a band
 * holding two. With no band active this costs nothing extra and uses the count
 * the categories route already returns.
 */
async function scopeCategoryCounts(
  filters: CatalogFilters,
  categories: Awaited<ReturnType<typeof listCategories>>,
) {
  if (!filters.band && !filters.search) {
    return categories;
  }

  return Promise.all(
    categories.map(async (category) => ({
      ...category,
      productCount: await countProducts({
        category: category.slug,
        ...(filters.search ? { search: filters.search } : {}),
        ...bandBounds(filters.band),
      }),
    })),
  );
}
