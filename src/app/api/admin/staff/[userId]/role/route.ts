import type { NextRequest } from "next/server";

import { readJson } from "@/lib/admin/route";
import { LAST_MANAGER, withStaffApi } from "@/lib/admin/staff-route";
import { unwrap } from "@/lib/api/client";
import { badRequest } from "@/lib/auth/api-response";

const OWN_ROLE =
  "Você não pode trocar o próprio papel. Peça a outra pessoa que gerencia o acesso.";

export async function PATCH(
  request: NextRequest,
  context: RouteContext<"/api/admin/staff/[userId]/role">,
) {
  const { userId } = await context.params;
  const [body, invalid] = await readJson(request);

  if (invalid) {
    return invalid;
  }

  const { role } = body as { role?: unknown };

  if (typeof role !== "string" || !role) {
    return badRequest("Escolha um papel.");
  }

  return withStaffApi(
    async (api) =>
      unwrap(
        await api.PATCH("/staff/{userId}/role", {
          params: { path: { userId } },
          body: { role },
        }),
      ),
    (selfId) => ({
      400: "Este papel não existe.",
      404: "Esta conta não existe mais.",
      409: userId === selfId ? OWN_ROLE : LAST_MANAGER,
    }),
  );
}
