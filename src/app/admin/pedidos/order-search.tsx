"use client";

import { useRouter } from "next/navigation";

import { FilterLink, useFilterNavigation } from "@/components/filter-navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLiveSearch } from "@/lib/use-live-search";

import { ordersHref } from "./orders-href";

/** Search by order number or customer, within the chosen status. */
export function OrderSearch({
  status,
  search,
}: {
  status: string | null;
  search: string;
}) {
  const router = useRouter();
  const { pending, start } = useFilterNavigation();
  const { value, setValue, searchNow } = useLiveSearch({
    committed: search,
    pending,
    // One step in the history per search, as in the store's catalogue.
    commit: (term) =>
      start(() =>
        (search ? router.replace : router.push)(
          ordersHref({ status, search: term }),
          { scroll: false },
        ),
      ),
  });

  return (
    <form
      role="search"
      className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap"
      onSubmit={(event) => {
        event.preventDefault();
        searchNow();
      }}
    >
      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Buscar por nº ou cliente..."
        aria-label="Buscar por número ou cliente"
        inputSize="admin"
        className="w-56 min-w-0 flex-grow font-mono text-[13px] md:flex-grow-0"
      />
      <Button type="submit" variant="secondary" size="admin">
        Buscar
      </Button>
      {search ? (
        <FilterLink
          href={ordersHref({ status, search: "" })}
          className="type-meta flex min-h-6 items-center text-[11px] text-muted hover:text-rust"
        >
          Limpar
        </FilterLink>
      ) : null}
    </form>
  );
}
