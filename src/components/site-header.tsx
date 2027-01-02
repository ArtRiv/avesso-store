import Link from "next/link";
import { Suspense } from "react";

import { AccountMenu } from "@/components/account-menu";
import { AccountIcon, BagIcon, SearchIcon } from "@/components/icons";
import { MobileMenu } from "@/components/mobile-menu";
import { StoreLogo } from "@/components/store-logo";
import { textLinkClass } from "@/components/text-link";
import { listNavigation } from "@/lib/catalog";
import { peekCart } from "@/lib/cart";
import { hasSession, sessionProfile } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

/**
 * docs/design-system.md §2: 80px tall, a hairline underneath, 96px of side
 * padding, three blocks spaced apart — wordmark, categories in meta, then
 * Buscar / Conta / Sacola.
 *
 * The categories come from the API rather than a constant. They are the
 * store's navigation and the backend keeps them unpaginated for exactly this
 * purpose; hard-coding four names here would mean a fifth category never
 * appearing in the header of the store that owns it.
 *
 * Whatever comes from the API arrives in its own time. A page that has nothing
 * to do with the catalogue must not wait for it to show its text.
 */
export async function SiteHeader() {
  const [signedIn, profile] = await Promise.all([
    hasSession(),
    sessionProfile(),
  ]);

  return (
    <header className="flex h-20 flex-none items-center justify-between border-b border-hairline px-6 md:px-12 lg:px-24">
      <div className="flex items-center gap-12">
        <Link
          href="/"
          className={cn(textLinkClass, "flex items-center")}
        >
          <StoreLogo />
        </Link>

        <nav className="hidden gap-8 lg:flex">
          <Suspense>
            <CategoryLinks />
          </Suspense>
        </nav>
      </div>

      <div className="flex items-center gap-4 md:gap-6">
        <Link
          href="/catalogo"
          className={cn(textLinkClass, "type-meta flex items-center gap-2")}
        >
          <SearchIcon />
          <span className="hidden md:inline">Buscar</span>
        </Link>

        {/* A menu with a session, a link without one. `hasSession()` rather
            than the profile decides which: the profile cookie is only written
            at sign-in, so someone signed in before it existed still has a live
            session and must still get the menu — without the address line. */}
        {signedIn ? (
          <AccountMenu
            name={profile?.name ?? null}
            email={profile?.email ?? null}
            backOffice={profile?.backOffice ?? false}
          />
        ) : (
          <Link
            href="/entrar"
            className={cn(textLinkClass, "type-meta flex items-center gap-2")}
          >
            <AccountIcon />
            <span className="hidden md:inline">Conta</span>
          </Link>
        )}

        <Link
          href="/sacola"
          className={cn(textLinkClass, "type-meta flex items-center gap-2")}
        >
          <BagIcon />
          <span>
            <span className="hidden md:inline">Sacola</span>
            {/* No count for a visitor: there is no guest cart, and zero would
                claim one. */}
            {signedIn ? (
              <Suspense
                // Holds the place of one digit, so the links beside it stay put.
                fallback={<span className="invisible md:ml-[1ch]">(0)</span>}
              >
                <BagCount />
              </Suspense>
            ) : null}
          </span>
        </Link>

        <MobileMenu categories={listNavigation()} />
      </div>
    </header>
  );
}

async function CategoryLinks() {
  const categories = await listNavigation();

  return categories.map((category) => (
    <Link
      key={category.id}
      href={`/catalogo?categoria=${category.slug}`}
      className={cn(textLinkClass, "type-meta")}
    >
      {category.name}
    </Link>
  ));
}

/**
 * The count comes from the API, not from summing quantities here — that is what
 * `itemCount` on GET /cart exists for.
 */
async function BagCount() {
  const cart = await peekCart();

  return cart ? ` (${cart.itemCount})` : null;
}
