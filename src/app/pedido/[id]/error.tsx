"use client";

import { ErrorScreen } from "@/components/error-screen";

/** The order exists, and could not be read now. */
export default function OrderError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ErrorScreen
      title="O pedido não carregou"
      onRetry={retry}
      exit={{ href: "/minha-conta/pedidos", label: "Ver meus pedidos" }}
    >
      Não conseguimos falar com o servidor. Tente de novo em alguns segundos.
    </ErrorScreen>
  );
}
