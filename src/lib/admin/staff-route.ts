import "server-only";

import { NextResponse } from "next/server";

import type { StatusCopy } from "@/lib/auth/api-response";
import { customerApi } from "@/lib/auth/session";

import { withAdminApi } from "./route";
import { adminAccess, staffManager } from "./session";

export const NOT_A_MANAGER = "Esta conta não gerencia o acesso da equipe.";

export const LAST_MANAGER =
  "A loja ficaria sem ninguém capaz de gerenciar o acesso. Dê essa permissão a outra pessoa antes.";

type AdminApi = NonNullable<Awaited<ReturnType<typeof customerApi>>>;

/**
 * `withAdminApi` for the staff routes: refuses an account without
 * `staff.manage` before the call, and hands the handler the caller's id, which
 * is what tells the two meanings of a 409 apart.
 */
export async function withStaffApi<T>(
  call: (api: AdminApi, selfId: string) => Promise<T>,
  copy: (selfId: string) => StatusCopy = () => ({}),
): Promise<NextResponse> {
  const me = await staffManager();

  // Without a session the shared gate below answers 401, which the browser
  // repairs with a refresh.
  if (!me && (await adminAccess()) !== "signed-out") {
    return NextResponse.json({ error: NOT_A_MANAGER }, { status: 403 });
  }

  const selfId = me?.id ?? "";

  return withAdminApi({ 403: NOT_A_MANAGER, ...copy(selfId) }, (api) =>
    call(api, selfId),
  );
}
