import "server-only";

import { NextResponse } from "next/server";

import { unwrap } from "@/lib/api/client";
import type { StatusCopy } from "@/lib/auth/api-response";
import { customerApi } from "@/lib/auth/session";

import { refusal, sessionExpired } from "./route";

export const NOT_A_MANAGER = "Esta conta não gerencia o acesso da equipe.";

export const LAST_MANAGER =
  "A loja ficaria sem ninguém capaz de gerenciar o acesso. Dê essa permissão a outra pessoa antes.";

type AdminApi = NonNullable<Awaited<ReturnType<typeof customerApi>>>;

/**
 * `withAdminApi` for the staff routes: refuses an account without
 * `staff.manage` before the call, and hands the handler the caller's id, which
 * is what tells the two meanings of a 409 apart. One question to the API
 * answers both.
 */
export async function withStaffApi<T>(
  call: (api: AdminApi, selfId: string) => Promise<T>,
  copy: (selfId: string) => StatusCopy = () => ({}),
): Promise<NextResponse> {
  const api = await customerApi();

  if (!api) {
    return sessionExpired();
  }

  let statusCopy: StatusCopy = {};

  try {
    const me = unwrap(await api.GET("/auth/me"));

    if (!me.permissions.includes("staff.manage")) {
      return NextResponse.json({ error: NOT_A_MANAGER }, { status: 403 });
    }

    statusCopy = { 403: NOT_A_MANAGER, ...copy(me.id) };

    return NextResponse.json(await call(api, me.id));
  } catch (error) {
    return refusal(error, statusCopy);
  }
}
