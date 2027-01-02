import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

import BagError from "@/app/sacola/error";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("waits for the customer, who can try again or leave", () => {
  vi.useFakeTimers();
  const retry = vi.fn();

  render(<BagError error={new Error("down")} retry={retry} />);
  act(() => {
    vi.advanceTimersByTime(60_000);
  });
  expect(router.push).not.toHaveBeenCalled();

  act(() => {
    screen.getByRole("button", { name: "Tentar de novo" }).click();
  });
  expect(retry).toHaveBeenCalledOnce();
  expect(
    screen.getByRole("link", { name: "Ver o catálogo" }).getAttribute("href"),
  ).toBe("/catalogo");
});
