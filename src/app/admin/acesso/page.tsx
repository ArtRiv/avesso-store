import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/admin/page-parts";
import { requireAdminApi, staffManager } from "@/lib/admin/session";
import { NOT_A_MANAGER } from "@/lib/admin/staff-route";
import { unwrap } from "@/lib/api/client";

import { StaffView } from "./staff-view";

export const metadata: Metadata = { title: "Acesso" };

const PER_PAGE = 20;

/** Who works here, and what each account may do. `staff.manage` only. */
export default async function StaffPage({
  searchParams,
}: PageProps<"/admin/acesso">) {
  const params = await searchParams;
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);

  const api = await requireAdminApi();
  const me = await staffManager();
  const result = me
    ? await api.GET("/staff", {
        params: { query: { page, perPage: PER_PAGE } },
      })
    : null;

  // The permission can be withdrawn between the two questions, so the
  // listing's own 403 reads the same as not having it.
  if (!me || !result || result.response.status === 403) {
    return (
      <>
        <PageHeader title="Acesso" />
        <p className="text-small text-muted">{NOT_A_MANAGER}</p>
      </>
    );
  }

  const data = unwrap(result);
  const lastPage = Math.max(1, Math.ceil(data.total / data.perPage));

  // Taking the access away from everybody on the last page empties it.
  if (page > lastPage) {
    redirect(`/admin/acesso?page=${String(lastPage)}`);
  }

  return (
    <>
      <PageHeader
        title="Acesso"
        meta={
          <span className="type-meta text-muted">
            {data.total} {data.total === 1 ? "conta" : "contas"} na equipe
          </span>
        }
      />
      <StaffView accounts={data.items} selfId={me.id} />
      {lastPage > 1 ? (
        <nav aria-label="Páginas" className="type-meta flex gap-6">
          {page > 1 ? (
            <Link href={`/admin/acesso?page=${String(page - 1)}`}>Anterior</Link>
          ) : null}
          <span className="text-muted">
            {page} de {lastPage}
          </span>
          {page < lastPage ? (
            <Link href={`/admin/acesso?page=${String(page + 1)}`}>Próxima</Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
