"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  BackOfficeIcon,
  CategoriesIcon,
  IntegrationsIcon,
  OrdersIcon,
  ProductsIcon,
  ReportsIcon,
  StaffIcon,
} from "@/components/admin-icons";
import {
  FilterNavigationProvider,
  FilterWaitBar,
} from "@/components/filter-navigation";
import type { SectionHref } from "@/lib/admin/sections";
import { ROLE_COPY, roleCopy } from "@/lib/admin/staff";
import { cn } from "@/lib/utils";

/**
 * The chrome every panel screen sits in: a 64px bar and a 240px rail.
 *
 * Two groups, no dashboard. The canvas has no home for the panel and this does
 * not invent one — `/admin` redirects to the first screen the account can open,
 * because a landing page with nothing on it is worse than arriving somewhere
 * useful.
 *
 * Relatórios was absent while the canvas's own note held: "the permissions
 * exist, the routes do not, and drawing those screens now would be the design
 * dictating the contract." The four routes behind `reports.read` are deployed
 * now, so the screen exists and the link is here. Clientes is still absent, for
 * exactly the reason that note gives.
 *
 * The rail shows only the screens the account can open, so no link leads to a
 * refusal. It protects nothing: every route re-asks the backend.
 *
 * Below `md` the rail becomes one row that scrolls sideways.
 */
const SECTIONS = [
  {
    label: "Catálogo",
    items: [
      { href: "/admin/produtos", label: "Produtos", Icon: ProductsIcon },
      { href: "/admin/categorias", label: "Categorias", Icon: CategoriesIcon },
    ],
  },
  {
    label: "Vendas",
    items: [
      { href: "/admin/pedidos", label: "Pedidos", Icon: OrdersIcon },
      { href: "/admin/relatorios", label: "Relatórios", Icon: ReportsIcon },
    ],
  },
  {
    label: "Canais",
    items: [
      { href: "/admin/integracoes", label: "Integrações", Icon: IntegrationsIcon },
    ],
  },
  {
    label: "Equipe",
    items: [{ href: "/admin/acesso", label: "Acesso", Icon: StaffIcon }],
  },
] satisfies {
  label: string;
  items: { href: SectionHref; label: string; Icon: typeof StaffIcon }[];
}[];

export function AdminShell({
  name,
  email,
  role,
  sections,
  children,
}: {
  /**
   * Shown in the bar alongside the email.
   */
  name?: string | null;
  email: string | null;
  /** The account\'s role in the API, when it said. */
  role?: string;
  /** The screens this account can open. */
  sections: readonly SectionHref[];
  children: React.ReactNode;
}) {
  const groups = SECTIONS.map((group) => ({
    ...group,
    items: group.items.filter((item) => sections.includes(item.href)),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="flex min-h-full flex-col bg-admin-bg">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-admin-hairline bg-paper px-4 md:px-8">
        <div className="flex items-center gap-4">
          <BackOfficeIcon className="text-ink" />
          <span className="type-meta tracking-[0.22em]">Back office</span>
          <span className="hidden h-5 w-px bg-admin-hairline md:block" />
          <Link
            href="/"
            className="type-meta flex min-h-9 items-center text-muted hover:text-rust"
          >
            AVESSO
          </Link>
        </div>
        <div className="hidden items-center gap-6 md:flex">
          {name || email ? (
            <div className="flex flex-col items-end">
              {name ? (
                <span className="text-[13px] font-medium text-ink leading-tight">
                  {name}
                </span>
              ) : null}
              {email ? (
                <span className="type-meta text-[11px] text-muted normal-case tracking-normal">
                  {email}
                </span>
              ) : null}
            </div>
          ) : null}
          {role && Object.hasOwn(ROLE_COPY, role) ? (
            <span className="type-meta border border-admin-hairline px-2 py-1 text-muted">
              {roleCopy(role).label}
            </span>
          ) : null}
        </div>
      </header>

      <div className="flex flex-grow flex-col items-stretch md:flex-row">
        <nav
          aria-label="Seções do painel"
          className="flex shrink-0 overflow-x-auto border-b border-admin-hairline bg-paper md:w-60 md:flex-col md:gap-8 md:border-r md:border-b-0 md:py-8"
        >
          {groups.map((section) => (
            <div key={section.label} className="flex gap-1 md:flex-col">
              <h2 className="type-meta hidden px-6 pb-2 text-admin-dim md:block">
                {section.label}
              </h2>
              {section.items.map((item) => (
                <RailLink key={item.href} {...item} />
              ))}
            </div>
          ))}
        </nav>

        <div className="flex min-w-0 flex-grow flex-col">
          <FilterNavigationProvider>
            <FilterWaitBar label="Atualizando a tela" className="-mb-0.5" />
            <main
              id="conteudo"
              tabIndex={-1}
              className="flex flex-grow flex-col gap-7 px-4 pt-6 pb-16 md:px-12 md:pt-8"
            >
              {children}
            </main>
          </FilterNavigationProvider>
        </div>
      </div>
    </div>
  );
}

/** On a phone the rail scrolls sideways, and the open section may be off it. */
function reveal(link: HTMLAnchorElement | null) {
  // Not scrollIntoView, which would move the page up or down as well.
  const rail = link?.closest("nav");

  if (!link || !rail) {
    return;
  }

  const item = link.getBoundingClientRect();
  const view = rail.getBoundingClientRect();

  if (item.left < view.left) {
    rail.scrollLeft -= view.left - item.left;
  } else if (item.right > view.right) {
    rail.scrollLeft += item.right - view.right;
  }
}

function RailLink({
  href,
  label,
  Icon,
}: {
  href: string;
  label: string;
  Icon: (props: { className?: string }) => React.ReactElement;
}) {
  const pathname = usePathname();
  // Prefix rather than equality: the product editor lives under
  // /admin/produtos/[id] and has to keep Produtos lit while it is open.
  const active = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      ref={active ? reveal : undefined}
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 border-b-2 px-4 py-3 text-[14px] leading-tight whitespace-nowrap md:border-b-0 md:border-l-2 md:px-6 md:py-2.5",
        active
          ? "border-ink bg-admin-bg font-medium text-ink"
          : "border-transparent text-muted hover:text-ink",
      )}
    >
      <Icon className={active ? "text-ink" : "text-muted"} />
      {label}
    </Link>
  );
}
