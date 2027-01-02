import type { Metadata } from "next";

import { AdminShell } from "@/components/admin/admin-shell";
import { siteConfig } from "@/config/site";
import { adminAccess, openSections, panelRole } from "@/lib/admin/session";
import { sessionPaused, sessionProfile } from "@/lib/auth/session";

import { AccessDenied, ServiceBusy, SignedOut } from "./access-refused";

export const metadata: Metadata = {
  title: {
    default: "Back office",
    template: `%s · Back office · ${siteConfig.name}`,
  },
  // The panel is not for the public and has no reason to be indexed.
  robots: { index: false, follow: false },
};

/**
 * The gate, and the chrome behind it.
 *
 * `adminAccess()` asks the API a question only an operator can be answered —
 * see src/lib/admin/session.ts for why there is nothing local to read. It runs
 * once per render and is memoised for that render only, so a permission
 * revoked between two page loads bites on the second.
 *
 * This is a gate on the UI. It is not the security boundary and must never be
 * mistaken for one: every route under /api/admin re-asks the backend, which
 * answers 403 or 404 on its own authority. A layout that renders is not
 * permission to write anything.
 *
 * There is no route group. The store's chrome is per-page rather than in the
 * root layout, so this inherits only `<html>` and the two fonts — exactly
 * what the panel wants and nothing it has to undo.
 */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const [access, paused, profile, sections, role] = await Promise.all([
    adminAccess(),
    sessionPaused(),
    sessionProfile(),
    openSections(),
    panelRole(),
  ]);

  if (access === "busy" || paused) {
    return <ServiceBusy />;
  }

  if (access === "signed-out") {
    return <SignedOut />;
  }

  if (access === "denied") {
    return <AccessDenied />;
  }

  // Still no route that reports the signed-in address — there is no /auth/me,
  // and the access token carries only a subject id. What changed is that the
  // address is now recorded at sign-in, in the session profile cookie, so the
  // bar can show the one this browser typed. A session older than that cookie
  // has none, and the bar renders without it rather than inventing one.
  return (
    <AdminShell
      name={profile?.name ?? null}
      email={profile?.email ?? null}
      role={role}
      sections={sections}
    >
      {children}
    </AdminShell>
  );
}
