"use client";

import { ErrorScreen } from "@/components/error-screen";

/** Any page without an error screen of its own. */
export default function RootError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ErrorScreen
      title="Algo deu errado"
      code={error.digest}
      onRetry={retry}
      exit={{ href: "/", label: "Ir ao início" }}
    >
      Não conseguimos carregar esta página. Tente de novo em alguns segundos.
    </ErrorScreen>
  );
}
