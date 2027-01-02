"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, use, useTransition } from "react";

import { WaitBar } from "@/components/wait-bar";
import { cn } from "@/lib/utils";

/**
 * The wait between choosing a filter and seeing its results.
 *
 * Filters live in the query string and the pages that read them render on the
 * server, so the screen only changes when the answer arrives. Until then the
 * old results stay where they are — nothing jumps, and a focused field stays
 * focused, which a `loading.tsx` replacing the page would not allow — and one
 * bar says that new ones are on the way.
 *
 * Everything that filters goes through the same transition: links through
 * `FilterLink`, fields and selects through `start`. That is what lets one bar
 * answer for all of them.
 */
type FilterNavigation = {
  /** Whether a filter was chosen and its page has not arrived yet. */
  pending: boolean;
  /** Runs a `router.push` or `router.replace` and tracks its page. */
  start: (navigate: () => void) => void;
};

const FilterNavigationContext = createContext<FilterNavigation | null>(null);

export function FilterNavigationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [pending, start] = useTransition();

  return (
    <FilterNavigationContext value={{ pending, start }}>
      {children}
    </FilterNavigationContext>
  );
}

export function useFilterNavigation(): FilterNavigation {
  const navigation = use(FilterNavigationContext);

  if (!navigation) {
    throw new Error("Falta um FilterNavigationProvider acima deste filtro.");
  }

  return navigation;
}

/** A link that changes the query string of the page it is on. */
export function FilterLink({
  href,
  ...props
}: Omit<React.ComponentProps<typeof Link>, "href" | "onNavigate"> & {
  href: string;
}) {
  const router = useRouter();
  const { start } = useFilterNavigation();

  return (
    <Link
      href={href}
      // Only for a navigation inside this tab. A new tab or a modified click
      // never gets here and stays the browser's business.
      onNavigate={(event) => {
        event.preventDefault();
        start(() => router.push(href));
      }}
      {...props}
    />
  );
}

/**
 * The bar itself. Its 2px are always there, so showing it moves nothing, and it
 * sticks to the top of the window for whoever filters from further down.
 */
export function FilterWaitBar({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  const { pending } = useFilterNavigation();

  return (
    <div className={cn("pointer-events-none sticky top-0 z-10", className)}>
      <div className="h-0.5">{pending ? <WaitBar label={label} /> : null}</div>
      <p role="status" className="sr-only">
        {pending ? label : ""}
      </p>
    </div>
  );
}

/** What the filters change: dimmed while it is about to be replaced. */
export function FilterResults({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const { pending } = useFilterNavigation();

  return (
    <div aria-busy={pending} className={cn(className, pending && "opacity-60")}>
      {children}
    </div>
  );
}
