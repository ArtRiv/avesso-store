"use client";

import { ErrorScreen } from "@/components/error-screen";

/** The checkout has nothing to show without the bag it is about. */
export default function CheckoutError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ErrorScreen
      title="O checkout não carregou"
      onRetry={retry}
      exit={{ href: "/sacola", label: "Voltar à sacola" }}
    >
      Não conseguimos falar com o servidor. Tente de novo em alguns segundos.
    </ErrorScreen>
  );
}
