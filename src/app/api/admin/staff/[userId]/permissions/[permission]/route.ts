import type { NextRequest } from "next/server";

import { isPermission } from "@/lib/admin/staff";
import { LAST_MANAGER, withStaffApi } from "@/lib/admin/staff-route";
import { unwrap } from "@/lib/api/client";
import { badRequest } from "@/lib/auth/api-response";

const COPY = {
  404: "Esta permissão já não está concedida à parte. A que vem do papel só sai trocando o papel.",
  409: LAST_MANAGER,
} as const;

export async function DELETE(
  _request: NextRequest,
  context: RouteContext<"/api/admin/staff/[userId]/permissions/[permission]">,
) {
  const { userId, permission } = await context.params;

  if (!isPermission(permission)) {
    return badRequest("Permissão desconhecida.");
  }

  return withStaffApi(
    async (api) =>
      unwrap(
        await api.DELETE("/staff/{userId}/permissions/{permission}", {
          params: { path: { userId, permission } },
        }),
      ),
    () => COPY,
  );
}
