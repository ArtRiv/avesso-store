import { PlainHeader } from "@/components/plain-header";

/**
 * Estrutura de layout para páginas de fluxo de autenticação e e-mail
 * (confirmação de e-mail, recuperação de senha, etc.).
 *
 * Utiliza cabeçalho simplificado com logo e área centralizada com largura máxima.
 */
export function AuthPageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <PlainHeader />

      <main
        id="conteudo"
        tabIndex={-1}
        className="flex flex-1 flex-col items-center px-6 py-12 md:py-24"
      >
        <div className="w-full max-w-[480px]">{children}</div>
      </main>
    </div>
  );
}
