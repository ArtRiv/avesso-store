"use client";

import { useRouter } from "next/navigation";
import { useOptimistic } from "react";

import { useFilterNavigation } from "@/components/filter-navigation";
import { FittedSelect } from "@/components/fitted-select";
import { ChevronIcon, SearchIcon } from "@/components/icons";
import { useLiveSearch } from "@/lib/use-live-search";

type Filters = { q: string; status: string; sort: string; categoria: string };

/** What the address leaves unsaid. */
const DEFAULTS: Filters = {
  q: "",
  status: "all",
  sort: "newest",
  categoria: "all",
};

/**
 * No page number: page 3 of the old result set is a different set of pieces, or
 * nothing at all.
 */
function productsHref(filters: Filters): string {
  const query = new URLSearchParams(
    Object.entries(filters).filter(
      ([key, value]) => value !== DEFAULTS[key as keyof Filters],
    ),
  ).toString();

  return query ? `/admin/produtos?${query}` : "/admin/produtos";
}

/**
 * Search, status and ordering — all three writing to the query string, so the
 * listing itself stays a server component and a filtered view is a URL an
 * operator can keep.
 *
 * The status filter is the one the API gates: it REQUIRES `products.read` and
 * answers 403 without it. The canvas notes that on the screen, and the note
 * stays — it explains why this control exists here and nowhere in the store.
 */
export function ProductFilters({
  search,
  status,
  sort,
  categoria,
  statuses,
  sorts,
  categories,
}: {
  search: string;
  status: string;
  sort: string;
  categoria: string;
  statuses: Readonly<Record<string, string>>;
  sorts: Readonly<Record<string, string>>;
  categories: Readonly<Record<string, string>>;
}) {
  const router = useRouter();
  const { pending, start } = useFilterNavigation();
  // What has been asked for, ahead of the page while it is on its way: the next
  // change builds on it, and the selects show the choice at once.
  const [asked, setAsked] = useOptimistic({ q: search, status, sort, categoria });

  function change(
    changes: Partial<typeof asked>,
    navigate: typeof router.push = router.push,
  ) {
    const next = { ...asked, ...changes };

    start(() => {
      setAsked(next);
      navigate(productsHref(next), { scroll: false });
    });
  }

  const { value, setValue, searchNow } = useLiveSearch({
    committed: search,
    pending,
    // One step in the history per search, as in the store's catalogue.
    commit: (q) => change({ q }, search ? router.replace : router.push),
  });

  return (
    <div className="flex flex-wrap items-center gap-3">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          searchNow();
        }}
        className="flex h-10 w-64 items-center gap-2.5 border border-admin-hairline bg-paper px-3.5 focus-within:border-ink focus-within:outline-1 focus-within:-outline-offset-2"
      >
        <SearchIcon className="size-4 shrink-0 text-admin-dim" />
        <input
          type="search"
          name="q"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Buscar por nome"
          aria-label="Buscar por nome"
          className="w-full bg-transparent text-[14px] outline-none placeholder:text-admin-dim"
        />
      </form>

      <Select
        label="Categoria"
        value={asked.categoria}
        options={categories}
        onChange={(categoria) => change({ categoria })}
      />
      <Select
        label="Status"
        value={asked.status}
        options={statuses}
        onChange={(status) => change({ status })}
      />
      <Select
        label="Ordem"
        value={asked.sort}
        options={sorts}
        onChange={(sort) => change({ sort })}
      />

      <span className="ml-auto type-meta text-admin-dim">
        Filtrar por status exige products.read
      </span>
    </div>
  );
}

/**
 * A native `select` wearing the canvas's box.
 *
 * Native rather than a Radix menu on purpose: the design draws a bordered
 * field with a chevron and no custom popup, and the platform control is
 * already correct on a keyboard, on a screen reader and on a phone. A
 * re-implementation would be more code that does less.
 *
 * The chevron is drawn rather than inherited: `appearance-none` takes the
 * browser's own arrow away, and without a replacement the field reads as a
 * caption, not as something that opens. That is how the status filter came to
 * be reported missing when it had been on the screen all along — the store
 * side already draws it in `catalog-controls.tsx`, and this matches it.
 */
function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Readonly<Record<string, string>>;
  onChange: (value: string) => void;
}) {
  const active = value !== Object.keys(options)[0];

  return (
    <label
      className={`relative flex h-10 items-center gap-2.5 border bg-paper px-3.5 focus-within:border-ink focus-within:outline-1 focus-within:-outline-offset-2 ${
        active ? "border-ink" : "border-admin-hairline"
      }`}
    >
      <span className="type-meta text-muted">{label}</span>
      <FittedSelect
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        options={Object.entries(options).map(([key, text]) => ({
          value: key,
          label: text,
        }))}
        className="text-[14px]"
      />
      <ChevronIcon className="pointer-events-none absolute right-3.5 text-admin-dim" />
    </label>
  );
}
