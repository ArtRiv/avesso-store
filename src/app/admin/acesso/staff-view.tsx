"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";

import { ChevronIcon } from "@/components/icons";
import { ConfirmAccessDialog } from "@/components/admin/confirm-access-dialog";
import { Badge } from "@/components/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  PERMISSION_COPY,
  PERMISSION_KEYS,
  permissionLabel,
  ROLE_COPY,
  roleCopy,
  type Permission,
  type StaffAccount,
} from "@/lib/admin/staff";
import {
  apiFetch,
  GENERIC_FALLBACK,
  problemMessage,
  SessionEndedError,
} from "@/lib/api/browser";

/** The answer of a BFF call, or the sentence to show in its place. */
async function ask<T>(
  path: string,
  init?: RequestInit,
): Promise<{ data: T } | { error: string }> {
  try {
    const response = await apiFetch(path, init);

    return response.ok
      ? { data: (await response.json()) as T }
      : { error: await problemMessage(response) };
  } catch (caught) {
    return {
      error:
        caught instanceof SessionEndedError ? caught.message : GENERIC_FALLBACK,
    };
  }
}

const lookup = (email: string) =>
  `/api/admin/staff?email=${encodeURIComponent(email)}`;

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

/**
 * The team, and the search that reaches whoever is not in it yet.
 *
 * The listing only holds people who already have some access, so promoting
 * someone starts by asking for their exact address. The address stays out of
 * the page's URL, and so out of the browser history.
 */
export function StaffView({
  accounts,
  selfId,
}: {
  accounts: StaffAccount[];
  selfId: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  /** Null while no search is on screen. */
  const [found, setFound] = useState<StaffAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastChange, setLastChange] = useState<{
    account: StaffAccount;
    done: string;
  } | null>(null);

  // The listing only holds who has some access, so the last permission takes
  // the card away, and the message in it.
  const gone =
    lastChange &&
    !found &&
    lastChange.account.effectivePermissions.length === 0 &&
    !accounts.some(({ id }) => id === lastChange.account.id)
      ? lastChange
      : null;

  /** One account, read again or just answered, in place of the one on screen. */
  function replace(fresh: StaffAccount | undefined) {
    setFound(
      (current) =>
        current?.map((a) => (fresh && a.id === fresh.id ? fresh : a)) ?? null,
    );
  }

  /** A refusal often means somebody else changed the account meanwhile. */
  async function readAgain(account: StaffAccount) {
    router.refresh();

    if (found) {
      const answer = await ask<{ items: StaffAccount[] }>(lookup(account.email));

      if ("data" in answer) {
        replace(answer.data.items[0]);
      }
    }
  }

  async function search() {
    if (busy) {
      return;
    }

    setBusy(true);
    setError(null);
    setLastChange(null);

    const answer = await ask<{ items: StaffAccount[] }>(
      lookup(email.trim()),
    );

    if ("error" in answer) {
      setError(answer.error);
      setFound(null);
    } else {
      setFound(answer.data.items);
    }

    setBusy(false);
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <form
        role="search"
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <Label htmlFor="staff-email">E-mail exato da conta</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="staff-email"
            type="email"
            required
            inputSize="admin"
            className="min-w-0 flex-1 basis-56"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
          />
          <Button type="submit" size="admin-lg" aria-disabled={busy}>
            {busy ? "Buscando" : "Buscar"}
          </Button>
          {found ? (
            <Button
              type="button"
              variant="secondary"
              size="admin-lg"
              onClick={() => {
                setFound(null);
                setEmail("");
                setLastChange(null);
              }}
            >
              Voltar à equipe
            </Button>
          ) : null}
        </div>
        <p className="text-[13px] text-muted">
          Para dar acesso a alguém, a pessoa precisa ter uma conta na loja.
        </p>
      </form>

      {error ? <Problem>{error}</Problem> : null}

      {found?.length === 0 ? (
        <p role="status" className="text-small text-muted">
          Nenhuma conta com esse e-mail.
        </p>
      ) : null}

      {gone ? (
        <p
          ref={takeFocus}
          role="status"
          tabIndex={-1}
          className="text-small text-moss outline-none"
        >
          {gone.done} {gone.account.name ?? gone.account.email} não abre mais o
          painel e saiu da lista.
        </p>
      ) : null}

      {(found ?? accounts).map((account) => (
        <AccountCard
          key={account.id}
          account={account}
          isSelf={account.id === selfId}
          onChanged={(changed, done) => {
            replace(changed);
            setLastChange({ account: changed, done });
            router.refresh();
          }}
          onRefused={() => {
            void readAgain(account);
          }}
        />
      ))}
    </div>
  );
}

// The button pressed can be a screen away from where the answer lands. Outside
// the component, so React calls it when the message appears and not per render.
const reveal = (node: HTMLElement | null) =>
  node?.scrollIntoView?.({ block: "nearest" });

/** For the message that replaces a card, which had the focus. */
const takeFocus = (node: HTMLElement | null) => node?.focus();

function Problem({ children }: { children: React.ReactNode }) {
  return (
    <p
      ref={reveal}
      role="alert"
      className="border-l-2 border-clay py-2 pl-3.5 text-small text-clay"
    >
      {children}
    </p>
  );
}

/** What is waiting for a yes: losing a permission, or moving to another role. */
type Pending = { role: string } | { revoke: string };

function AccountCard({
  account,
  isSelf,
  onChanged,
  onRefused,
}: {
  account: StaffAccount;
  isSelf: boolean;
  onChanged: (account: StaffAccount, done: string) => void;
  onRefused: () => void;
}) {
  const ids = useId();
  const card = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [permission, setPermission] = useState<Permission | "">("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<
    { done: string } | { error: string } | null
  >(null);

  const who = account.name ?? account.email;
  const chosenRole = role ?? account.role;
  const roles = Object.keys(ROLE_COPY).includes(account.role)
    ? Object.keys(ROLE_COPY)
    : [...Object.keys(ROLE_COPY), account.role];
  const grantable = PERMISSION_KEYS.filter(
    (key) => !account.effectivePermissions.includes(key),
  );

  async function send(path: string, init: RequestInit, done: string) {
    setBusy(true);
    setResult(null);

    const answer = await ask<StaffAccount>(
      `/api/admin/staff/${account.id}${path}`,
      init,
    );

    if ("error" in answer) {
      setResult({ error: answer.error });
      onRefused();
    } else {
      setResult({ done });
      setPermission("");
      // What was clicked may be leaving the card: keep the focus on the card.
      opener.current = null;
      onChanged(answer.data, done);
    }

    setRole(null);
    setBusy(false);
    setPending(null);
  }

  function confirm(next: Pending) {
    opener.current = document.activeElement as HTMLElement | null;
    setResult(null);
    setPending(next);
  }

  return (
    <article
      ref={card}
      tabIndex={-1}
      aria-labelledby={`${ids}-name`}
      className="flex flex-col gap-5 border border-admin-hairline bg-paper p-5 outline-none md:p-7"
    >
      <header className="flex flex-col gap-1.5">
        <h2 id={`${ids}-name`} className="font-heading text-h3 break-words">
          {who}
        </h2>
        {account.name ? (
          <p className="text-[13px] break-all text-muted">{account.email}</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Badge tone="neutral">{roleCopy(account.role).label}</Badge>
          {isSelf ? <Badge tone="moss">Você</Badge> : null}
        </div>
      </header>

      {isSelf ? (
        <p className="text-[13px] text-muted">
          Só outra pessoa que gerencia o acesso muda o seu papel ou dá
          permissões a você.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${ids}-role`}>Papel</Label>
          <div className="flex flex-wrap gap-2">
            <Choice
              id={`${ids}-role`}
              value={chosenRole}
              onChange={setRole}
              options={roles.map((name) => [name, roleCopy(name).label])}
            />
            <Button
              type="button"
              variant="secondary"
              size="admin-lg"
              aria-disabled={busy || chosenRole === account.role}
              onClick={() => {
                if (!busy && chosenRole !== account.role) {
                  confirm({ role: chosenRole });
                }
              }}
            >
              Trocar papel
            </Button>
          </div>
          <p className="text-[13px] text-muted">{roleCopy(chosenRole).about}</p>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <h3 className="type-meta">Permissões extras</h3>
        {account.directPermissions.length === 0 ? (
          <p className="text-[13px] text-muted">
            Nenhuma além do que o papel já dá.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-admin-hairline border-y border-admin-hairline">
            {account.directPermissions.map((grant) => (
              <li
                key={grant.permission}
                className="flex items-center justify-between gap-3 py-3"
              >
                <PermissionText name={grant.permission} />
                <Button
                  type="button"
                  variant="destructive"
                  size="admin"
                  disabled={busy}
                  aria-label={`Remover ${permissionLabel(grant.permission)}`}
                  onClick={() => {
                    confirm({ revoke: grant.permission });
                  }}
                >
                  Remover
                </Button>
              </li>
            ))}
          </ul>
        )}

        {account.rolePermissions.length > 0 ? (
          <details>
            <summary className="type-meta cursor-pointer py-1 text-muted">
              Do papel ({account.rolePermissions.length})
            </summary>
            <ul className="flex flex-col gap-3 pt-3">
              {account.rolePermissions.map((key) => (
                <li key={key}>
                  <PermissionText name={key} />
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        {!isSelf && grantable.length > 0 ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${ids}-grant`}>Outra permissão</Label>
            <div className="flex flex-wrap gap-2">
              <Choice
                id={`${ids}-grant`}
                value={permission}
                onChange={(value) => {
                  setPermission(value as Permission | "");
                }}
                options={[
                  ["", "Escolha"],
                  ...grantable.map(
                    (key) => [key, PERMISSION_COPY[key].label] as const,
                  ),
                ]}
              />
              <Button
                type="button"
                variant="secondary"
                size="admin-lg"
                aria-disabled={busy || permission === ""}
                onClick={() => {
                  if (busy || permission === "") {
                    return;
                  }

                  // With nothing left to grant, this button leaves the card.
                  if (grantable.length === 1) {
                    card.current?.focus();
                  }

                  void send(
                    "/permissions",
                    json("POST", { permission }),
                    "Permissão concedida.",
                  );
                }}
              >
                Conceder
              </Button>
            </div>
            {permission ? (
              <p className="text-[13px] text-muted">
                {PERMISSION_COPY[permission].about}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {result && "error" in result ? <Problem>{result.error}</Problem> : null}
      {result && "done" in result ? (
        <p role="status" className="text-small text-moss">
          {result.done}
        </p>
      ) : null}

      {pending ? (
        <ConfirmAccessDialog
          title={
            "role" in pending
              ? `Trocar o papel de ${who}?`
              : `Remover “${permissionLabel(pending.revoke)}” de ${who}?`
          }
          action={"role" in pending ? "Trocar papel" : "Remover permissão"}
          busy={busy}
          onCancel={() => {
            setPending(null);
          }}
          onConfirm={() => {
            void ("role" in pending
              ? send(
                  "/role",
                  json("PATCH", { role: pending.role }),
                  "Papel atualizado.",
                )
              : send(
                  `/permissions/${pending.revoke}`,
                  { method: "DELETE" },
                  "Permissão removida.",
                ));
          }}
          onClosed={() => {
            // The button that opened this may be gone with what it removed.
            const back = opener.current;
            (back?.isConnected ? back : card.current)?.focus();
          }}
        >
          {"role" in pending ? (
            <>
              De {roleCopy(account.role).label} para{" "}
              {roleCopy(pending.role).label}. {roleCopy(pending.role).about} As
              permissões extras continuam valendo.
            </>
          ) : (
            <>
              {account.rolePermissions.includes(pending.revoke)
                ? `O papel ${roleCopy(account.role).label} continua dando esta permissão.`
                : isSelf
                  ? "Você perde esta permissão na hora."
                  : "A perda vale a partir da próxima ação da pessoa."}
            </>
          )}
        </ConfirmAccessDialog>
      ) : null}
    </article>
  );
}

function PermissionText({ name }: { name: string }) {
  const copy = PERMISSION_COPY[name as Permission];

  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[14px]">{permissionLabel(name)}</span>
      {copy ? (
        <span className="text-[13px] text-muted">{copy.about}</span>
      ) : null}
    </span>
  );
}

/** The panel's native `select`, with its chevron. */
function Choice({
  id,
  value,
  options,
  onChange,
}: {
  id: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
}) {
  return (
    <span className="relative flex min-w-0 flex-1 basis-56 items-center">
      <select
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="h-11 w-full appearance-none rounded-[2px] border border-hairline bg-paper pr-10 pl-3.5 text-[15px] focus-visible:border-ink focus-visible:-outline-offset-2"
      >
        {options.map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
      <ChevronIcon className="pointer-events-none absolute right-3.5 text-admin-dim" />
    </span>
  );
}
