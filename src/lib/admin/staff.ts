import type { components } from "@/lib/api/schema";

/** What the Acesso screen and its routes share: the words for roles and permissions. */

export type StaffAccount = components["schemas"]["StaffAccountResponse"];
export type Permission =
  components["schemas"]["GrantPermissionDto"]["permission"];

/**
 * Every key of the catalogue in plain words. The type makes a permission added
 * upstream fail the typecheck here until it has a name.
 */
export const PERMISSION_COPY: Readonly<
  Record<Permission, { label: string; about: string }>
> = {
  "products.read": {
    label: "Ver o catálogo",
    about: "Vê no painel todas as peças, inclusive rascunhos e arquivadas.",
  },
  "products.create": {
    label: "Cadastrar peças",
    about: "Cria peças e categorias novas.",
  },
  "products.update": {
    label: "Editar peças",
    about: "Muda preço, estoque, tamanhos, fotos e categorias.",
  },
  "products.delete": {
    label: "Arquivar peças",
    about: "Tira peças da loja e apaga categorias.",
  },
  "orders.read": {
    label: "Ver pedidos",
    about: "Vê os pedidos de todos os clientes.",
  },
  "orders.update_status": {
    label: "Movimentar pedidos",
    about: "Marca como pago, enviado e entregue, e compra etiquetas.",
  },
  "orders.cancel": {
    label: "Cancelar pedidos",
    about: "Cancela pedidos de qualquer cliente.",
  },
  "orders.refund": {
    label: "Reembolsar pedidos",
    about: "Devolve o dinheiro de um pedido pago.",
  },
  "customers.read": {
    label: "Ver clientes",
    about: "Vê os dados de quem compra.",
  },
  "coupons.read": {
    label: "Ver cupons",
    about: "Vê os cupons de desconto.",
  },
  "coupons.create": {
    label: "Criar cupons",
    about: "Cria cupons de desconto.",
  },
  "coupons.update": {
    label: "Editar cupons",
    about: "Muda cupons que já existem.",
  },
  "coupons.delete": {
    label: "Apagar cupons",
    about: "Remove cupons de desconto.",
  },
  "reports.read": {
    label: "Ver relatórios",
    about: "Vê receita, vendas por peça e sacolas abertas.",
  },
  "staff.manage": {
    label: "Gerenciar o acesso",
    about:
      "Muda papéis e permissões da equipe. Quem tem isto pode liberar qualquer outro acesso.",
  },
  "integrations.read": {
    label: "Ver integrações",
    about: "Vê os canais de venda conectados.",
  },
  "integrations.manage": {
    label: "Gerenciar integrações",
    about: "Conecta, sincroniza e desconecta canais de venda.",
  },
};

export const PERMISSION_KEYS = Object.keys(PERMISSION_COPY) as Permission[];

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && Object.hasOwn(PERMISSION_COPY, value);
}

/** A key this build does not know yet is shown as it came. */
export function permissionLabel(key: string): string {
  return isPermission(key) ? PERMISSION_COPY[key].label : key;
}

/** The three seeded roles. The API takes the name and has no route to list them. */
export const ROLE_COPY = {
  customer: {
    label: "Cliente",
    about: "Compra na loja. Não entra no painel.",
  },
  operator: {
    label: "Operação",
    about: "Cuida dos pedidos e das integrações, vê catálogo e relatórios.",
  },
  admin: {
    label: "Administração",
    about: "Faz tudo, inclusive gerenciar o acesso.",
  },
} as const;

export function roleCopy(name: string): { label: string; about: string } {
  return Object.hasOwn(ROLE_COPY, name)
    ? ROLE_COPY[name as keyof typeof ROLE_COPY]
    : { label: name, about: "" };
}
