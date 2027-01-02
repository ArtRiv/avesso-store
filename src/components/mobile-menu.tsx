"use client";

import Link from "next/link";
import { Dialog } from "radix-ui";
import { Suspense, use, useState } from "react";

import { StoreLogo } from "@/components/store-logo";
import { headerLinkClass, textLinkClass } from "@/components/text-link";
import { cn } from "@/lib/utils";

type Categories = Promise<{ id: string; name: string; slug: string }[]>;

/**
 * Mobile navigation menu for the storefront.
 *
 * It provides access to the categories when the screen is too narrow for the
 * header's main nav. It follows the design's "no icon library" rule by using
 * plain text "Menu" and "Fechar" triggers.
 */
export function MobileMenu({ categories }: { categories: Categories }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={cn(headerLinkClass, "lg:hidden")}>
        Menu
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/25" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[280px] flex-col overflow-y-auto border-l border-ink bg-paper px-8 pt-[18px] pb-8 outline-none"
          aria-describedby={undefined}>
          <div className="mb-8 flex items-center justify-between">
            <Dialog.Title className="type-meta text-muted">Menu</Dialog.Title>
            <Dialog.Close className={cn(headerLinkClass, "-mr-1.5")}>
              Fechar
            </Dialog.Close>
          </div>

          <nav aria-label="Categorias" className="flex flex-col">
            <Link
              href="/catalogo"
              className={cn(textLinkClass, "text-h3 py-3")}
              onClick={() => setOpen(false)}
            >
              Todas as peças
            </Link>
            <div className="my-3 h-px w-full bg-hairline" />
            <Suspense>
              <CategoryLinks
                categories={categories}
                onNavigate={() => setOpen(false)}
              />
            </Suspense>
          </nav>

          <div className="mt-auto pt-8">
            <div className="type-meta text-muted">
              <StoreLogo className="text-[12px] tracking-[0.16em]" />
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CategoryLinks({
  categories,
  onNavigate,
}: {
  categories: Categories;
  onNavigate: () => void;
}) {
  return use(categories).map((category) => (
    <Link
      key={category.id}
      href={`/catalogo?categoria=${category.slug}`}
      className={cn(textLinkClass, "text-h3 py-3")}
      onClick={onNavigate}
    >
      {category.name}
    </Link>
  ));
}
