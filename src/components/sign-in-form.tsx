"use client";

import { useState } from "react";

import { problemDetails, problemMessage } from "@/lib/api/browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TextButton } from "@/components/text-link";

/**
 * Formulário de autenticação: e-mail, senha, ações de entrar, criar conta e
 * recuperação de senha.
 *
 * Reutilizado tanto na página de login quanto no painel inline acionado ao
 * tentar adicionar um item à sacola sem sessão ativa.
 */
export function SignInForm({
  onDone,
  onForgotPassword,
  onCreateAccount,
}: {
  onDone: () => void;
  onForgotPassword: () => void;
  onCreateAccount: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The address the API says was never confirmed. */
  const [unverified, setUnverified] = useState<string | null>(null);

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitting(true);
        setError(null);
        setUnverified(null);

        void (async () => {
          try {
            const response = await fetch("/api/auth/login", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ email, password }),
            });

            if (response.ok) {
              onDone();

              return;
            }

            const { code } = await problemDetails(response);

            if (code === "EMAIL_NOT_VERIFIED") {
              setUnverified(email);
            }

            setError(await problemMessage(response));
          } catch {
            setError(
              "Não conseguimos falar com o servidor. Verifique sua conexão e tente de novo.",
            );
          } finally {
            setSubmitting(false);
          }
        })();
      }}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="signin-email">E-mail</Label>
          <Input
            id="signin-email"
            type="email"
            required
            autoComplete="username"
            placeholder="seu@email.com.br"
            value={email}
            aria-describedby={error ? "signin-error" : undefined}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="signin-password">Senha</Label>
          <Input
            id="signin-password"
            type="password"
            required
            autoComplete="current-password"
            className="font-mono"
            placeholder="••••••••"
            value={password}
            aria-describedby={error ? "signin-error" : undefined}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        {/* The message never says which half was wrong — the backend refuses
            to, so that nothing here can be used to discover which addresses
            have accounts, and the copy keeps that promise. */}
        {error ? (
          <p id="signin-error" role="alert" className="text-small text-clay">
            {error}
          </p>
        ) : null}

        {unverified ? (
          <ResendVerification key={unverified} email={unverified} />
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <Button type="submit" disabled={submitting}>
          {submitting ? "Entrando" : "Entrar"}
        </Button>
        <Button type="button" variant="secondary" onClick={onCreateAccount}>
          Criar conta
        </Button>
      </div>

      <TextButton className="text-small self-start py-1 text-muted" onClick={onForgotPassword}>
        Esqueci minha senha
      </TextButton>
    </form>
  );
}

function ResendVerification({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function resend() {
    setState("sending");
    setError(null);

    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (response.ok) {
        setState("sent");

        return;
      }

      setError(await problemMessage(response));
    } catch {
      setError(
        "Não conseguimos falar com o servidor. Verifique sua conexão e tente de novo.",
      );
    }

    setState("idle");
  }

  return (
    <div className="flex flex-col gap-2">
      <p role="status" className="text-small text-muted">
        {state === "sent"
          ? "Se houver uma conta com esse e-mail, o novo link de confirmação chega em instantes. Ele vale por 24 horas."
          : ""}
      </p>
      {state === "sent" ? null : (
        <Button
          type="button"
          variant="secondary"
          disabled={state === "sending"}
          onClick={() => void resend()}
        >
          {state === "sending" ? "Enviando" : "Reenviar link"}
        </Button>
      )}
      {error ? (
        <p role="alert" className="text-small text-clay">
          {error}
        </p>
      ) : null}
    </div>
  );
}
