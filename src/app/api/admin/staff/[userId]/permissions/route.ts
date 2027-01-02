import type { NextRequest } from "next/server";

import { readJson } from "@/lib/admin/route";
import { isPermission } from "@/lib/admin/staff";
import { withStaffApi } from "@/lib/admin/staff-route";
import { unwrap } from "@/lib/api/client";
import { badRequest } from "@/lib/auth/api-response";

const COPY = {
  404: "Esta conta não existe mais.",
  409: "Você não pode conceder permissões para a própria conta. Peça a outra pessoa que gerencia o acesso.",
} as const;

export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/admin/staff/[userId]/permissions">,
) {
  const { userId } = await context.params;
  const [body, invalid] = await readJson(request);

  if (invalid) {
    return invalid;
  }

  const { permission } = body as { permission?: unknown };

  if (!isPermission(permission)) {
    return badRequest("Escolha uma permissão.");
  }

  return withStaffApi(
    async (api) =>
      unwrap(
        await api.POST("/staff/{userId}/permissions", {
          params: { path: { userId } },
          body: { permission },
        }),
      ),
    () => COPY,
  );
}
