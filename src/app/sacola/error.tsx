"use client";

import { ErrorScreen } from "@/components/error-screen";

/** The bag could not be read, which is not the same as empty. */
export default function BagError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ErrorScreen
      title="A sacola não carregou"
      onRetry={retry}
      exit={{ href: "/catalogo", label: "Ver o catálogo" }}
    >
      Não conseguimos falar com o servidor. Suas peças continuam guardadas: tente
      de novo em alguns segundos.
    </ErrorScreen>
  );
}
