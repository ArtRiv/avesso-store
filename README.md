# avesso-store

Storefront de e-commerce moderno e responsivo desenvolvido com Next.js 16 (App Router), consumindo o backend headless [commerce-core](https://github.com/ArtRiv/commerce-core).

## Stack

- [Next.js](https://nextjs.org/) 16 (App Router, Turbopack) + TypeScript
- Tailwind CSS v4
- Cliente de API tipado gerado a partir do OpenAPI (`pnpm api:types`)
- Autenticação BFF com cookies `httpOnly` seguros
- Testes unitários com [Vitest](https://vitest.dev/) e Testing Library
- Testes end-to-end (E2E) com [Playwright](https://playwright.dev/)

## Funcionalidades

- **Catálogo & PDP**: Navegação por categorias, filtros, ordenação e seleção dinâmica de variantes de produtos.
- **Sacola de Compras**: Gestão de itens reativa com cálculo de subtotal e quantidades no servidor.
- **Cálculo de Frete**: Integração com Melhor Envio e faixas de CEP com consulta automática de endereço via CEP.
- **Checkout Híbrido**: Oferece as formas que a API tem configuradas: Pix (QR Code dinâmico do Asaas), Cartão de crédito (Mercado Pago) ou Stripe. Pede o CPF ou CNPJ só quando a forma exige, e não o guarda.
- **Área do Cliente**: Histórico e detalhamento de pedidos em tempo real (`/minha-conta/pedidos`).
- **Painel Administrativo (`/admin`)**: Gestão de catálogo e variantes, acompanhamento de pedidos, emissão de etiquetas de envio, relatórios de vendas e gestão de acesso da equipe (`staff.manage`). Cada tela oferece só as ações que a conta pode fazer; quem decide é a API.
- **Customização de Marca**: Identidade visual (cores, logo, nome da loja) centralizada em `src/config/site.ts`.
- **Conformidade Legal**: Páginas de Trocas e Devoluções, Termos de Uso e Política de Privacidade conforme o Decreto Federal 7.962/2013 e CDC Art. 49.

## Rodando o projeto

Requisitos: Node >= 22.18 e pnpm 10.

```bash
# 1. Dependências
pnpm install

# 2. Variáveis de ambiente (ver "Fotos de produto" abaixo)
cp .env.example .env.local

# 3. Sincronizar tipos com a API (OpenAPI)
# lê o openapi.json da main do commerce-core; OPENAPI_SOURCE aponta para outro arquivo ou URL
pnpm api:types

# 4. Iniciar em desenvolvimento
pnpm dev
```

A aplicação estará disponível em `http://localhost:5173`.

```bash
# Build e execução em produção
pnpm build
pnpm start
```

## Limites por cliente

A API limita entrada, cadastro, renovação de sessão, frete e pagamento por
endereço. Como é o servidor da loja que a chama, configure `STOREFRONT_SECRET`
com o mesmo valor nos dois lados (32 caracteres ou mais, sem prefixo
`NEXT_PUBLIC_`) para que cada visitante tenha o seu limite. O endereço vem dos
cabeçalhos que a Vercel escreve, e só é enviado lá.

## Fotos de produto

A loja só carrega fotos dos hosts listados em `NEXT_PUBLIC_IMAGE_HOSTS`, no
build. Para o Supabase Storage, o valor é o host do projeto Supabase
(`<ref>.supabase.co`). Sem a variável, cada peça aparece como bloco de cor.

## Testes

```bash
# Testes unitários e de componentes
pnpm test

# Testes end-to-end
pnpm test:e2e
```

## Documentação

- [Playbook de Onboarding do Lojista](docs/CLIENT_ONBOARDING_PLAYBOOK.md)
- [Arquitetura do Storefront](docs/architecture.md)
- [Plano do projeto](https://github.com/ArtRiv/commerce-core/blob/main/docs/plan.md)
