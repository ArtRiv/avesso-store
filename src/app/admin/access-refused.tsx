import Link from "next/link";

import { BackOfficeIcon } from "@/components/admin-icons";
import { Button } from "@/components/ui/button";

import { TryAgain } from "./try-again";

/**
 * The three ways in which the panel does not open.
 *
 * All are quiet, and none accuses anyone. A customer who follows a link to
 * /admin has done nothing wrong, and copy that treated the visit as an
 * intrusion would be both rude and a small confirmation that something worth
 * guarding is here.
 */
function Refusal({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action: React.ReactNode;
}) {
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="flex min-h-full flex-grow items-center justify-center bg-admin-bg px-6 py-12"
    >
      <div className="flex w-full max-w-[420px] flex-col gap-6 border border-admin-hairline bg-paper p-6 md:p-10">
        <BackOfficeIcon className="text-muted" />
        <div className="flex flex-col gap-3">
          <h1 className="font-heading text-h3">{title}</h1>
          <p className="text-small text-muted">{children}</p>
        </div>
        {action}
      </div>
    </main>
  );
}

export function SignedOut() {
  return (
    <Refusal
      title="Entre para abrir o painel"
      action={
        <Button asChild size="admin" className="self-start">
          <Link href="/entrar?next=/admin">Entrar</Link>
        </Button>
      }
    >
      A sessão expirou ou nunca começou. O painel abre com a mesma conta da
      loja, desde que ela tenha acesso a ele.
    </Refusal>
  );
}

/** The API could not say who this is. It is not about the account. */
export function ServiceBusy() {
  return (
    <Refusal title="O serviço está ocupado" action={<TryAgain />}>
      Não conseguimos confirmar o acesso desta conta agora. Você não precisa
      entrar de novo: tente outra vez em alguns segundos.
    </Refusal>
  );
}

export function AccessDenied() {
  return (
    <Refusal
      title="Esta conta não abre o painel"
      action={
        <Button asChild variant="secondary" size="admin" className="self-start">
          <Link href="/">Voltar para a loja</Link>
        </Button>
      }
    >
      O painel abre para quem trabalha na loja. Se esta conta deveria ter
      acesso, quem administra a loja pode liberar em Acesso, no painel.
    </Refusal>
  );
}
