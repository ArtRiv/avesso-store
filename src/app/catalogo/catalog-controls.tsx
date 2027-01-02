"use client";

import { useRouter } from "next/navigation";
import { useOptimistic } from "react";

import { useFilterNavigation } from "@/components/filter-navigation";
import { FittedSelect } from "@/components/fitted-select";
import { ChevronIcon, SearchIcon } from "@/components/icons";
import {
  catalogHref,
  SEARCH_MAX_LENGTH,
  SORTS,
  type CatalogFilters,
  type SortValue,
} from "@/lib/catalog-filters";
import { useLiveSearch } from "@/lib/use-live-search";

/**
 * Controles do catálogo: campo de busca e seletor de ordenação.
 *
 * Atualizam os parâmetros de busca da URL, mantendo o estado no histórico
 * e permitindo compartilhamento de links com filtros aplicados.
 */
export function CatalogControls({ filters }: { filters: CatalogFilters }) {
  const router = useRouter();
  const { pending, start } = useFilterNavigation();
  // What has been asked for, which is ahead of `filters` while a page is on its
  // way. Each change builds on it, so a search and a sort in quick succession
  // both count, and the select shows the choice at once.
  const [asked, setAsked] = useOptimistic(filters);

  function change(
    changes: Partial<CatalogFilters>,
    navigate: typeof router.push = router.push,
  ) {
    start(() => {
      setAsked({ ...asked, ...changes });
      navigate(catalogHref(asked, changes), { scroll: false });
    });
  }

  const { value, setValue, searchNow } = useLiveSearch({
    committed: filters.search ?? "",
    pending,
    // One step in the history per search, not one per pause in the typing:
    // back leaves the search instead of undoing it letter by letter.
    commit: (term) =>
      change(
        { search: term || null },
        filters.search ? router.replace : router.push,
      ),
  });

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-6">
      <form
        role="search"
        className="flex h-12 items-center gap-3 rounded-[2px] border border-hairline bg-paper px-4 focus-within:border-ink focus-within:outline-1 focus-within:-outline-offset-2 md:w-[280px]"
        onSubmit={(event) => {
          event.preventDefault();
          searchNow();
        }}
      >
        <SearchIcon className="shrink-0 text-muted" />
        <input
          type="search"
          maxLength={SEARCH_MAX_LENGTH}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Buscar por nome"
          aria-label="Buscar por nome"
          className="h-full w-full min-w-0 bg-transparent text-[14px] text-ink outline-none placeholder:text-muted"
        />
      </form>

      <div className="type-meta relative flex h-12 items-center gap-4 rounded-[2px] border border-hairline bg-paper px-4 focus-within:border-ink focus-within:outline-1 focus-within:-outline-offset-2">
        <label htmlFor="catalog-sort" className="text-muted">
          Ordenar
        </label>
        <FittedSelect
          id="catalog-sort"
          options={SORTS}
          value={asked.sort}
          onChange={(event) =>
            change({ sort: event.target.value as SortValue })
          }
          className="type-meta text-ink"
          boxClassName="max-md:flex-1"
        />
        <ChevronIcon className="pointer-events-none absolute right-4" />
      </div>
    </div>
  );
}
