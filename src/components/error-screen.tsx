"use client";

import Link from "next/link";
import { useTransition } from "react";

import { PlainHeader } from "@/components/plain-header";
import { Button } from "@/components/ui/button";
import { WaitBar } from "@/components/wait-bar";

/**
 * What an `error.tsx` shows: what happened, a way to try again, and a way out.
 * It never leaves by itself, so nobody loses the page while reading it.
 */
export function ErrorScreen({
  title,
  children,
  code,
  onRetry,
  exit,
}: {
  title: string;
  children: React.ReactNode;
  /** What to quote to whoever reads the server log. */
  code?: string;
  onRetry: () => void;
  exit: { href: string; label: string };
}) {
  const [pending, start] = useTransition();

  return (
    <>
      <PlainHeader />
      <main
        id="conteudo"
        tabIndex={-1}
        className="flex flex-1 flex-col items-start gap-6 px-6 py-16 md:px-12 lg:px-24"
      >
        <div role="alert" className="flex flex-col gap-3">
          <h1 className="text-h2 md:text-h1">{title}</h1>
          <p className="text-body max-w-[560px] text-muted">{children}</p>
          {code ? (
            <p className="type-meta text-muted">Código: {code}</p>
          ) : null}
        </div>

        <div className="h-0.5 w-full max-w-[560px]">
          {pending ? <WaitBar label="Tentando de novo" /> : null}
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            aria-disabled={pending}
            onClick={() => {
              if (!pending) {
                start(onRetry);
              }
            }}
          >
            Tentar de novo
          </Button>
          <Button asChild variant="secondary">
            <Link href={exit.href}>{exit.label}</Link>
          </Button>
        </div>
      </main>
    </>
  );
}
