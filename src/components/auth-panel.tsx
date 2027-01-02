"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

/**
 * Painel com borda destacada para fluxos de autenticação e formulários de login.
 * Utilizado tanto no modal/painel inline quanto nas páginas dedicadas.
 */
export function AuthPanel({
  title,
  note,
  heading: Heading = "h1",
  takeFocus = false,
  className,
  children,
}: {
  title: string;
  note?: string;
  /** `h2` where the page already has a title of its own. */
  heading?: "h1" | "h2";
  /**
   * For a panel that took the place of what the customer was using: the focus
   * goes to its title, which is also how a screen reader learns of it.
   */
  takeFocus?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (takeFocus) {
      titleRef.current?.focus();
    }
  }, [takeFocus, title]);

  return (
    <section
      className={cn(
        "flex flex-col gap-6 border border-ink bg-paper p-6 md:p-8",
        className,
      )}
    >
      <div className="flex flex-col gap-2">
        <Heading ref={titleRef} tabIndex={-1} className="text-h3 outline-none">
          {title}
        </Heading>
        {note ? <p className="text-small text-muted">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}
