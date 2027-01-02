"use client";

import { useTransition } from "react";

import { PageHeader } from "@/components/admin/page-parts";
import { Button } from "@/components/ui/button";

/** A screen of the panel that could not be read. The menu stays around it. */
export default function AdminError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const [pending, start] = useTransition();

  return (
    <>
      <PageHeader title="Esta tela não carregou" />
      <div role="alert" className="flex flex-col gap-2 text-small text-muted">
        <p>O servidor não respondeu como deveria. Tente de novo em instantes.</p>
        {error.digest ? (
          <p className="type-meta">Código: {error.digest}</p>
        ) : null}
      </div>
      <Button
        type="button"
        size="admin"
        className="self-start"
        aria-disabled={pending}
        onClick={() => {
          if (!pending) {
            start(retry);
          }
        }}
      >
        {pending ? "Tentando" : "Tentar de novo"}
      </Button>
    </>
  );
}
