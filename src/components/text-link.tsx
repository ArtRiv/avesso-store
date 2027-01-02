import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * Estilo base para links textuais: sem sublinhado por padrão e transição para rust no hover.
 */
export const textLinkClass = cn(
  "transition-colors duration-100 hover:text-rust",
);

/** A control of the store's header: the icon is small, what can be tapped is not. */
export const headerLinkClass = cn(
  textLinkClass,
  "type-meta flex h-11 items-center gap-2 px-1.5",
);

export function TextLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={cn(textLinkClass, className)}>
      {children}
    </Link>
  );
}

/** The same thing where the action is local and there is nowhere to navigate. */
export function TextButton({
  onClick,
  className,
  children,
}: {
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} className={cn(textLinkClass, className)}>
      {children}
    </button>
  );
}
