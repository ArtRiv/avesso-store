import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

import { AdminShell } from "./admin-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/acesso",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("the rail of the panel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    delete (HTMLElement.prototype as { scrollLeft?: number }).scrollLeft;
  });

  it("brings the open section into view by scrolling sideways only", () => {
    const scrollIntoView = vi.fn();
    const scrolled = new Map<Element, number>();
    Object.assign(HTMLElement.prototype, { scrollIntoView });
    Object.defineProperty(HTMLElement.prototype, "scrollLeft", {
      configurable: true,
      get() {
        return scrolled.get(this) ?? 0;
      },
      set(value: number) {
        scrolled.set(this, value);
      },
    });
    // A 375px rail, with the open link ending 125px past it.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        return (
          this.tagName === "NAV"
            ? { left: 0, right: 375 }
            : { left: 400, right: 500 }
        ) as DOMRect;
      },
    );

    const { getByRole } = render(
      <AdminShell email={null} sections={["/admin/acesso"]}>
        <p />
      </AdminShell>,
    );

    expect(getByRole("navigation").scrollLeft).toBe(125);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});

describe("the role in the panel's bar", () => {
  const bar = (role?: string) =>
    render(
      <AdminShell email="a@b.test" role={role} sections={[]}>
        <p />
      </AdminShell>,
    ).getByRole("banner").textContent;

  it.each([
    ["admin", "Administração"],
    ["operator", "Operação"],
  ])("names %s", (role, label) => {
    expect(bar(role)).toContain(label);
  });

  it.each([undefined, "auditor", "constructor"])(
    "says nothing for %s",
    (role) => {
      expect(bar(role)).toBe("Back officeAVESSOa@b.test");
    },
  );
});
