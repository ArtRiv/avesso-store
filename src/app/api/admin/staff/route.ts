import type { NextRequest } from "next/server";

import { withStaffApi } from "@/lib/admin/staff-route";
import { unwrap } from "@/lib/api/client";
import { badRequest } from "@/lib/auth/api-response";

const COPY = { 400: "Confira o e-mail digitado." } as const;

/**
 * Finding one account by its exact address, which is how somebody who is not
 * staff yet is reached. The listing itself is rendered by the screen.
 */
export async function GET(request: NextRequest) {
  const email = request.nextUrl.searchParams.get("email")?.trim();

  if (!email) {
    return badRequest(COPY[400]);
  }

  return withStaffApi(
    async (api) =>
      unwrap(await api.GET("/staff", { params: { query: { email } } })),
    () => COPY,
  );
}
