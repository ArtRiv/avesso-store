import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { IntegrationsView } from "./integrations-view";

// Mock do router do Next.js
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
    push: vi.fn(),
  }),
}));

const MANAGE = ["integrations.read", "integrations.manage"];

describe("IntegrationsView", () => {
  it("renderiza todos os canais de marketplace no hub", () => {
    render(<IntegrationsView integrations={[]} permissions={MANAGE} />);

    expect(screen.getByText("Integrações & Marketplaces")).toBeInTheDocument();
    expect(screen.getByText("Mercado Livre")).toBeInTheDocument();
    expect(screen.getByText("Shopee")).toBeInTheDocument();
    expect(screen.getByText("Amazon SP-API")).toBeInTheDocument();
  });

  it("exibe estado desconectado e botões de conexão em 1-clique para todos os canais", () => {
    render(<IntegrationsView integrations={[]} permissions={MANAGE} />);

    expect(screen.getAllByText("Desconectado")).toHaveLength(3);
    expect(
      screen.getByRole("button", { name: "Conectar com Mercado Livre" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Conectar com Shopee" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Conectar com Amazon SP-API" }),
    ).toBeInTheDocument();
  });

  it("exibe estado conectado do Mercado Livre com vendedor e botões de ação", () => {
    render(
      <IntegrationsView
        permissions={MANAGE}
        integrations={[
          {
            provider: "MERCADO_LIVRE",
            connected: true,
            status: "ACTIVE",
            expiresAt: "2026-10-06T18:00:00.000Z",
            metadata: { nickname: "LOJA_OFICIAL_AVESSO" },
          },
        ]}
      />,
    );

    expect(screen.getByText("Conectado")).toBeInTheDocument();
    expect(screen.getByText("LOJA_OFICIAL_AVESSO")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sincronizar Catálogo" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Desconectar" }),
    ).toBeInTheDocument();
  });

  it("exibe estado conectado da Shopee com loja e botões de ação", () => {
    render(
      <IntegrationsView
        permissions={MANAGE}
        integrations={[
          {
            provider: "SHOPEE",
            connected: true,
            status: "ACTIVE",
            expiresAt: "2026-10-06T20:00:00.000Z",
            metadata: { shopId: 654321, shopName: "AVESSO Oficial Shopee" },
          },
        ]}
      />,
    );

    expect(screen.getByText("Conectado")).toBeInTheDocument();
    expect(screen.getByText("AVESSO Oficial Shopee")).toBeInTheDocument();
    expect(screen.getByText("654321")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sincronizar Catálogo" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Desconectar" }),
    ).toBeInTheDocument();
  });

  it("exibe estado conectado da Amazon SP-API com Seller ID, marketplace Brasil e botões de ação", () => {
    render(
      <IntegrationsView
        permissions={MANAGE}
        integrations={[
          {
            provider: "AMAZON",
            connected: true,
            status: "ACTIVE",
            expiresAt: "2026-10-07T21:00:00.000Z",
            metadata: {
              sellingPartnerId: "A21TJRUUN4KGV",
              marketplaceId: "A2Q3Y263D00KWC",
              dppCompliant: true,
            },
          },
        ]}
      />,
    );

    expect(screen.getByText("Conectado")).toBeInTheDocument();
    expect(screen.getByText("A21TJRUUN4KGV")).toBeInTheDocument();
    expect(screen.getByText(/Brasil \(A2Q3Y263D00KWC\)/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sincronizar Catálogo" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Desconectar" }),
    ).toBeInTheDocument();
  });

  it("renderiza banner de sucesso quando initialConnected é verdadeiro para Mercado Livre", () => {
    render(
      <IntegrationsView
        permissions={MANAGE}
        integrations={[]}
        initialConnected={true}
      />,
    );

    expect(
      screen.getByText(/Mercado Livre conectado com sucesso!/),
    ).toBeInTheDocument();
  });

  it("renderiza banner de sucesso quando initialConnected é 'shopee'", () => {
    render(
      <IntegrationsView
        permissions={MANAGE}
        integrations={[]}
        initialConnected="shopee"
      />,
    );

    expect(
      screen.getByText(/Shopee conectada com sucesso!/),
    ).toBeInTheDocument();
  });

  it("renderiza banner de sucesso quando initialConnected é 'amazon'", () => {
    render(
      <IntegrationsView
        permissions={MANAGE}
        integrations={[]}
        initialConnected="amazon"
      />,
    );

    expect(
      screen.getByText(/Amazon SP-API conectada com sucesso!/),
    ).toBeInTheDocument();
  });

  it("mostra os canais sem oferecer ações a quem só tem integrations.read", () => {
    render(
      <IntegrationsView
        permissions={["integrations.read"]}
        integrations={[
          {
            provider: "MERCADO_LIVRE",
            connected: true,
            status: "ACTIVE",
            expiresAt: "2026-10-06T18:00:00.000Z",
            metadata: { nickname: "LOJA_OFICIAL_AVESSO" },
          },
        ]}
      />,
    );

    expect(screen.getByText("LOJA_OFICIAL_AVESSO")).toBeInTheDocument();
    expect(screen.getAllByText("Desconectado")).toHaveLength(2);
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.queryByText(/botão abaixo/)).not.toBeInTheDocument();
  });
});
