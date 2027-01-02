"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { WaitBar } from "@/components/wait-bar";

/** Long enough for a failed try to end before the next one begins. */
export const RETRY_MS = 15_000;

/**
 * Stands where the pieces would be while the API does not answer.
 *
 * The API sleeps when idle and takes about a minute to wake, and the first
 * request is what wakes it. So this keeps asking, and the page fills in by
 * itself: nothing here is an error the customer has to solve.
 */
export function CatalogUnavailable() {
  const router = useRouter();
  const [pending, start] = useTransition();

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        start(() => router.refresh());
      }
    }, RETRY_MS);

    return () => clearInterval(timer);
  }, [router]);

  return (
    <section className="flex flex-col items-start gap-6">
      <div role="status" className="flex flex-col gap-3">
        <p className="text-h3">As peças não carregaram</p>
        <p className="text-body max-w-[560px] text-muted">
          O catálogo demorou a responder. Esta página tenta de novo sozinha, e
          as peças aparecem aqui assim que ele voltar.
        </p>
      </div>

      <div className="h-0.5 w-full max-w-[560px]">
        {pending ? <WaitBar label="Buscando as peças" /> : null}
      </div>

      <Button
        variant="secondary"
        aria-disabled={pending}
        onClick={() => {
          if (!pending) {
            start(() => router.refresh());
          }
        }}
      >
        Tentar de novo
      </Button>
    </section>
  );
}
