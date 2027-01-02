import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { components } from "@/lib/api/schema";

import { OrderActions } from "./order-actions";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

type Order = components["schemas"]["OrderResponse"];

/** The buttons an order in this status offers to somebody with these. */
function offered(status: Order["status"], permissions: string[]) {
  render(
    <OrderActions
      order={{ id: "o1", status } as Order}
      permissions={permissions}
    />,
  );

  return screen.queryAllByRole("button").map((button) => button.textContent);
}

describe("what staff is offered on an order", () => {
  it.each([
    ["CREATED", [], []],
    ["CREATED", ["orders.update_status"], ["Marcar como pago"]],
    ["CREATED", ["orders.cancel"], ["Cancelar"]],
    ["PAID", ["orders.update_status"], ["Gerar Etiqueta", "Marcar como enviado"]],
    ["PAID", ["orders.refund"], ["Reembolsar"]],
    ["SHIPPED", ["orders.update_status"], ["Marcar como entregue"]],
    ["SHIPPED", ["orders.read"], []],
  ] as const)("%s with %j", (status, permissions, buttons) => {
    expect(offered(status, [...permissions])).toEqual(buttons);
  });

  it("says an order has nowhere to go only when it has not", () => {
    offered("DELIVERED", ["orders.update_status"]);
    expect(screen.getByText("Sem transições disponíveis")).toBeInTheDocument();
  });

  it("says so when the account is what lacks the move", () => {
    offered("PAID", ["orders.read"]);
    expect(
      screen.getByText("Esta conta não muda este pedido"),
    ).toBeInTheDocument();
  });
});
