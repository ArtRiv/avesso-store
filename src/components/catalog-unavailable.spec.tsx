import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { CatalogUnavailable, RETRY_MS } from "./catalog-unavailable";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockClear();
  render(<CatalogUnavailable />);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("asks again by itself while someone is looking", () => {
  expect(screen.getByRole("status")).toHaveTextContent("não carregaram");

  act(() => vi.advanceTimersByTime(RETRY_MS * 2));
  expect(refresh).toHaveBeenCalledTimes(2);

  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  act(() => vi.advanceTimersByTime(RETRY_MS * 3));
  expect(refresh).toHaveBeenCalledTimes(2);
});

it("asks again on demand", () => {
  fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
  expect(refresh).toHaveBeenCalledOnce();
});
