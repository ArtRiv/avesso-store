import Link from "next/link";

import { StoreLogo } from "@/components/store-logo";
import { textLinkClass } from "@/components/text-link";
import { cn } from "@/lib/utils";

/** The header of a screen with one job: the logo, and nothing that competes. */
export function PlainHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex h-20 flex-none items-center justify-between gap-6 border-b border-hairline px-6 md:px-12 lg:px-24">
      <Link href="/" className={cn(textLinkClass, "flex items-center py-2")}>
        <StoreLogo />
      </Link>

      {children}
    </header>
  );
}
