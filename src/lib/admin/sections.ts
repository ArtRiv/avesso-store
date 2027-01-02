import type { Permission } from "./staff";

/** Each screen of the panel, in menu order, and the permissions that open it: any one is enough. */
const OPENS_WITH = {
  "/admin/produtos": ["products.read"],
  "/admin/categorias": ["products.read"],
  "/admin/pedidos": ["orders.read"],
  "/admin/relatorios": ["reports.read"],
  "/admin/integracoes": ["integrations.read", "integrations.manage"],
  "/admin/acesso": ["staff.manage"],
} as const satisfies Record<string, readonly Permission[]>;

export type SectionHref = keyof typeof OPENS_WITH;

export function sectionsFor(permissions: readonly string[]): SectionHref[] {
  return (Object.keys(OPENS_WITH) as SectionHref[]).filter((href) =>
    OPENS_WITH[href].some((permission) => permissions.includes(permission)),
  );
}
