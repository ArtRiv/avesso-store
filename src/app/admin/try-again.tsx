"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";

/** Asks the server for this same address again. */
export function TryAgain() {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <Button
      type="button"
      size="admin"
      className="self-start"
      aria-disabled={pending}
      onClick={() => {
        if (!pending) {
          start(() => router.refresh());
        }
      }}
    >
      {pending ? "Tentando" : "Tentar de novo"}
    </Button>
  );
}
