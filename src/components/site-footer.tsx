import { Suspense } from "react";

import { TextLink } from "@/components/text-link";
import { formatLegalFooter, siteConfig } from "@/config/site";
import { listNavigation } from "@/lib/catalog";
import { cn } from "@/lib/utils";

/** The padding is for a thumb: the lines stay as far apart as the design has them. */
const ITEM_CLASS = "text-small py-1";

const PAYMENT_METHODS = ["Visa", "Mastercard", "Elo", "Pix", "Boleto"];

export function SiteFooter() {
  const { name, legal } = siteConfig;

  return (
    <footer className="mt-auto flex flex-col gap-12 px-6 md:px-12 lg:px-24 pt-16 pb-12">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-12">
        <Column title="Loja">
          {/* The rest of the page does not wait for the API. */}
          <Suspense>
            <CategoryLinks />
          </Suspense>
        </Column>

        <Column title="Ajuda">
          <TextLink href="/trocas-e-devolucoes" className={ITEM_CLASS}>
            Trocas e devoluções
          </TextLink>
          <TextLink href="/termos#entrega" className={ITEM_CLASS}>
            Prazos de entrega
          </TextLink>
          <span className={ITEM_CLASS}>Guia de medidas</span>
          <TextLink
            href={`mailto:${legal.contact.email}?subject=Atendimento%20ao%20Cliente`}
            className={ITEM_CLASS}
          >
            Falar com atendimento
          </TextLink>
        </Column>

        <Column title="Institucional">
          <span className={ITEM_CLASS}>Sobre a {name}</span>
          <span className={ITEM_CLASS}>Onde produzimos</span>
          <TextLink href="/privacidade" className={ITEM_CLASS}>
            Política de privacidade
          </TextLink>
          <TextLink href="/termos" className={ITEM_CLASS}>
            Termos de uso
          </TextLink>
        </Column>

        <Column title="Contato">
          <TextLink
            href={`mailto:${legal.contact.email}`}
            className={cn(ITEM_CLASS, "wrap-anywhere")}
          >
            {/* Too long for half a phone, so it breaks after the @. */}
            {legal.contact.email.split("@")[0]}@<wbr />
            {legal.contact.email.split("@")[1]}
          </TextLink>
          <span className={ITEM_CLASS}>{legal.contact.hours}</span>
          <span className={ITEM_CLASS}>
            {legal.address.city} {legal.address.state}
          </span>
        </Column>
      </div>

      <div className="type-meta flex flex-col gap-6 border-t border-hairline pt-6 text-muted md:flex-row md:items-center md:justify-between">
        <span>{formatLegalFooter(legal)}</span>
        <span className="flex flex-wrap gap-4">
          {PAYMENT_METHODS.map((method) => (
            <span key={method}>{method}</span>
          ))}
        </span>
      </div>
    </footer>
  );
}

async function CategoryLinks() {
  const categories = await listNavigation();

  return categories.map((category) => (
    <TextLink
      key={category.id}
      href={`/catalogo?categoria=${category.slug}`}
      className={ITEM_CLASS}
    >
      {category.name}
    </TextLink>
  ));
}

function Column({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="type-meta mb-1 text-muted">{title}</h2>
      {children}
    </div>
  );
}
