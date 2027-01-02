import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { StaffAccount } from "@/lib/admin/staff";

import { StaffView } from "./staff-view";

const { apiFetch, refresh } = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/api/browser", async (original) => ({
  ...(await original<typeof import("@/lib/api/browser")>()),
  apiFetch,
}));

function account(
  id: string,
  { role = [], direct = [] }: { role?: string[]; direct?: string[] } = {},
): StaffAccount {
  return {
    id,
    email: `${id}@loja.test`,
    name: id,
    role: "operator",
    rolePermissions: role,
    directPermissions: direct.map((permission) => ({
      permission,
      grantedAt: "2026-08-01T12:00:00.000Z",
      grantedById: null,
    })),
    effectivePermissions: [...role, ...direct],
    emailVerifiedAt: null,
    createdAt: "2026-08-01T12:00:00.000Z",
  };
}

const refusal = (status: number) =>
  Response.json({ error: "Recusado." }, { status });

const card = (name: string) => within(screen.getByRole("article", { name }));

async function search(email: string) {
  const user = userEvent.setup();
  const field = screen.getByLabelText("E-mail exato da conta");

  await user.clear(field);
  await user.type(field, email);
  await user.click(screen.getByRole("button", { name: "Buscar" }));
}

beforeEach(() => {
  apiFetch.mockReset();
  refresh.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("the search result", () => {
  it("keeps the account on screen when another one's answer arrives late", async () => {
    const user = userEvent.setup();
    let answerAna: (response: Response) => void = () => {};

    apiFetch.mockImplementation((path: string) => {
      if (path.includes("ana%40")) {
        return Promise.resolve(Response.json({ items: [account("ana")] }));
      }
      if (path.includes("bia%40")) {
        return Promise.resolve(Response.json({ items: [account("bia")] }));
      }

      return new Promise<Response>((resolve) => {
        answerAna = resolve;
      });
    });

    render(<StaffView accounts={[]} selfId="me" />);
    await search("ana@loja.test");
    await user.selectOptions(
      await card("ana").findByLabelText("Outra permissão"),
      "products.create",
    );
    await user.click(card("ana").getByRole("button", { name: "Conceder" }));
    await search("bia@loja.test");
    await screen.findByRole("article", { name: "bia" });

    await act(async () => {
      answerAna(Response.json(account("ana", { direct: ["products.create"] })));
    });

    expect(screen.getByRole("article", { name: "bia" })).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "ana" })).toBeNull();
  });

  it("reads the account again after a refusal", async () => {
    const user = userEvent.setup();

    apiFetch.mockResolvedValueOnce(
      Response.json({ items: [account("ana", { direct: ["orders.read"] })] }),
    );
    render(<StaffView accounts={[]} selfId="me" />);
    await search("ana@loja.test");

    apiFetch
      .mockResolvedValueOnce(refusal(404))
      .mockResolvedValueOnce(Response.json({ items: [account("ana")] }));
    await user.click(
      await screen.findByRole("button", { name: "Remover Ver pedidos" }),
    );
    await user.click(screen.getByRole("button", { name: "Remover permissão" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Recusado.");
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Remover Ver pedidos" }),
      ).toBeNull();
    });
  });
});

describe("a refusal", () => {
  it("scrolls to the message once, not on every keystroke", async () => {
    const user = userEvent.setup();

    apiFetch.mockResolvedValue(refusal(400));
    render(<StaffView accounts={[]} selfId="me" />);
    await search("ana@loja.test");
    await screen.findByRole("alert");
    await user.type(screen.getByLabelText("E-mail exato da conta"), "abc");

    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("refreshes the listing and gives the focus back to the button", async () => {
    const user = userEvent.setup();

    apiFetch.mockResolvedValue(refusal(409));
    render(<StaffView accounts={[account("rui")]} selfId="me" />);
    await user.selectOptions(screen.getByLabelText("Papel"), "admin");
    await user.click(screen.getByRole("button", { name: "Trocar papel" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Trocar papel",
      }),
    );

    await screen.findByRole("alert");
    expect(refresh).toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Trocar papel" })).toHaveFocus();
    });
  });
});

it("keeps the focus on Conceder after granting", async () => {
  const user = userEvent.setup();

  apiFetch.mockResolvedValue(Response.json(account("rui")));
  render(<StaffView accounts={[account("rui")]} selfId="me" />);
  await user.selectOptions(
    screen.getByLabelText("Outra permissão"),
    "products.create",
  );
  const grant = screen.getByRole("button", { name: "Conceder" });
  await user.click(grant);

  await screen.findByText("Permissão concedida.");
  expect(grant).toHaveFocus();
  await user.click(grant);
  expect(apiFetch).toHaveBeenCalledTimes(1);
});

it("offers on one's own card only what the API accepts", () => {
  render(
    <StaffView
      accounts={[account("me", { direct: ["orders.read"] })]}
      selfId="me"
    />,
  );

  expect(screen.queryByLabelText("Papel")).toBeNull();
  expect(screen.queryByLabelText("Outra permissão")).toBeNull();
  expect(screen.getByText(/Só outra pessoa/)).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Remover Ver pedidos" }),
  ).toBeInTheDocument();
});

describe("what the removal dialog says", () => {
  it.each([
    [["orders.read"], /continua dando/, /perda/],
    [[], /perda/, /continua dando/],
  ])("when the role gives %j", async (role, said, unsaid) => {
    const user = userEvent.setup();

    render(
      <StaffView
        accounts={[account("rui", { role, direct: ["orders.read"] })]}
        selfId="me"
      />,
    );
    await user.click(
      screen.getByRole("button", { name: "Remover Ver pedidos" }),
    );

    expect(screen.getByRole("dialog")).toHaveTextContent(said);
    expect(screen.getByRole("dialog")).not.toHaveTextContent(unsaid);
  });
});

describe("somebody who leaves the team", () => {
  it("leaves the message behind when the card goes, and the focus on it", async () => {
    const user = userEvent.setup();
    const bia = account("bia", { direct: ["orders.read"] });
    const { rerender } = render(
      <StaffView
        accounts={[account("ana", { direct: ["orders.read"] }), bia]}
        selfId="me"
      />,
    );

    apiFetch.mockResolvedValueOnce(Response.json(account("ana")));
    await user.click(
      card("ana").getByRole("button", { name: "Remover Ver pedidos" }),
    );
    await user.click(screen.getByRole("button", { name: "Remover permissão" }));
    await card("ana").findByText("Permissão removida.");

    // What the refresh brings: the listing only holds who has some access.
    rerender(<StaffView accounts={[bia]} selfId="me" />);

    const message = screen.getByText(
      "Permissão removida. ana não abre mais o painel e saiu da lista.",
    );
    expect(message).toHaveFocus();
    expect(screen.queryByRole("article", { name: "ana" })).toBeNull();

    // Until something else is done.
    apiFetch.mockResolvedValueOnce(Response.json({ items: [] }));
    await search("ana@loja.test");
    expect(message).not.toBeInTheDocument();
  });
});
