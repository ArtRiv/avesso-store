import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  FilterNavigationProvider,
  FilterResults,
  FilterWaitBar,
  useFilterNavigation,
} from "./filter-navigation";

/** Stands in for a page that takes as long as the test wants. */
let arrive: () => void;

function Filter() {
  const { start } = useFilterNavigation();

  return (
    <button
      onClick={() =>
        start(
          () =>
            new Promise<void>((resolve) => {
              arrive = resolve;
            }),
        )
      }
    >
      Filtrar
    </button>
  );
}

beforeEach(() => {
  render(
    <FilterNavigationProvider>
      <Filter />
      <FilterWaitBar label="Atualizando as peças" />
      <FilterResults>
        <p>Resultado</p>
      </FilterResults>
    </FilterNavigationProvider>,
  );
});

describe("FilterNavigation", () => {
  it("shows the bar from the click until the page arrives", async () => {
    const results = screen.getByText("Resultado").parentElement;

    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(results).toHaveAttribute("aria-busy", "false");

    await userEvent.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(
      screen.getByRole("progressbar", { name: "Atualizando as peças" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Atualizando as peças");
    expect(results).toHaveAttribute("aria-busy", "true");

    await act(async () => arrive());
    await vi.waitFor(() =>
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(results).toHaveAttribute("aria-busy", "false");
  });
});
