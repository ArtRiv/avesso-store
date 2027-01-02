import type { Metadata } from "next";

import { Crumb, PageHeader } from "@/components/admin/page-parts";
import { panelPermissions, requireAdminApi } from "@/lib/admin/session";
import { unwrap } from "@/lib/api/client";

import { NewProductForm } from "./new-product-form";

export const metadata: Metadata = { title: "Novo produto" };

/**
 * Creating a product.
 *
 * The canvas draws the button and never the screen behind it, so this follows
 * the editor's shape rather than inventing a second visual language: the same
 * cards, the same field sizes, the same words.
 *
 * A product is born DRAFT and stays off the storefront until moved to ACTIVE —
 * there is no publish route, that is what `status` on the editor's PATCH is
 * for. So this screen creates and then hands over to the editor, where the
 * sizes panel and the rest of the catalogue work already live.
 */
export default async function NewProductPage() {
  const api = await requireAdminApi("/admin/produtos");

  if (!(await panelPermissions()).includes("products.create")) {
    return (
      <>
        <Crumb href="/admin/produtos" label="Produtos" />
        <PageHeader title="Novo produto" />
        <p className="text-small text-muted">Esta conta não cadastra peças.</p>
      </>
    );
  }

  const categories = unwrap(await api.GET("/categories"));

  return (
    <>
      <Crumb href="/admin/produtos" label="Produtos" />
      <NewProductForm categories={categories} />
    </>
  );
}
