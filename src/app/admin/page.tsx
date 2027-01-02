import { redirect } from "next/navigation";

import { PageHeader } from "@/components/admin/page-parts";
import {
  adminAccess,
  AdminAccessError,
  openSections,
} from "@/lib/admin/session";

/**
 * The panel has no dashboard, so /admin is not a page — it is a doorway to the
 * first screen this account can open.
 *
 * The canvas draws six screens and none of them is a home. Inventing one would
 * mean inventing its content, and a home whose content is invented is worse
 * than arriving where the work starts.
 */
export default async function AdminIndex() {
  if ((await adminAccess()) === "busy") {
    throw new AdminAccessError("busy");
  }

  const [first] = await openSections();

  if (first) {
    redirect(first);
  }

  // Permissions that only write, such as `products.create` alone.
  return (
    <>
      <PageHeader title="Back office" />
      <p className="text-small text-muted">
        Esta conta ainda não abre nenhuma tela do painel. Quem gerencia o acesso
        pode liberar uma permissão de ver.
      </p>
    </>
  );
}
