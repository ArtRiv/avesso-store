// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/api/client", () => ({ apiAs: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ customerApi: vi.fn() }));
vi.mock("./session", () => ({ adminAccess: vi.fn() }));

import { ApiError } from "@/lib/api/errors";

import { refusal } from "./route";

const COPY = { 409: "Recarregue a página." };

const conflict = (code?: "PAYMENT_AWAITING_CONFIRMATION") =>
  new ApiError(
    409,
    { statusCode: 409, message: "refused", error: "Conflict", code },
    null,
  );

describe("refusal", () => {
  it("tells staff that the order is paid and only the confirmation is late", async () => {
    const response = refusal(conflict("PAYMENT_AWAITING_CONFIRMATION"), COPY);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "PAYMENT_AWAITING_CONFIRMATION",
      error:
        "O pagamento deste pedido já foi feito e falta só a confirmação. O pedido não foi alterado. Se demorar, confira no painel do provedor.",
    });
  });

  it("keeps the route's own text for any other conflict", async () => {
    const response = refusal(conflict(), COPY);

    expect(await response.json()).toMatchObject({ error: COPY[409] });
  });
});
