"use client";

import { useId, useRef, useState } from "react";

import { ChevronIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

/**
 * Keeps the filters behind one button where they do not fit beside the pieces,
 * so that a phone opens on the pieces. From `lg` up the button goes away and
 * the filters are always there.
 */
export function FilterDisclosure({
  summary,
  children,
}: {
  /** What is chosen now, read without opening. */
  summary: string;
  children: React.ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cn(
          "type-meta flex h-12 w-full cursor-pointer items-center gap-4 rounded-[2px] border bg-paper px-4 lg:hidden",
          open ? "border-ink" : "border-hairline",
        )}
      >
        <span className="text-muted">Filtrar</span>
        <span className="min-w-0 truncate">{summary}</span>
        <ChevronIcon className={cn("ml-auto shrink-0", open && "rotate-180")} />
      </button>

      <div
        id={id}
        className={cn("max-lg:pt-8", !open && "max-lg:hidden")}
        onClick={(event) => {
          // A choice closes the panel, and the focus stays on the screen.
          if (event.target instanceof Element && event.target.closest("a")) {
            setOpen(false);
            button.current?.focus();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
