import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SEARCH_PAUSE_MS, useLiveSearch } from "./use-live-search";

const commit = vi.fn();

function Field({
  committed,
  pending = true,
}: {
  committed: string;
  pending?: boolean;
}) {
  const { value, setValue, searchNow } = useLiveSearch({
    committed,
    pending,
    commit,
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        searchNow();
      }}
    >
      <input
        aria-label="Busca"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    </form>
  );
}

const input = () => screen.getByLabelText("Busca");
const type = (value: string) =>
  fireEvent.change(input(), { target: { value } });
const pause = () => act(() => vi.advanceTimersByTime(SEARCH_PAUSE_MS));

beforeEach(() => {
  vi.useFakeTimers();
  commit.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useLiveSearch", () => {
  it("searches once, after the typing pauses", () => {
    render(<Field committed="" />);

    type("c");
    act(() => vi.advanceTimersByTime(SEARCH_PAUSE_MS - 1));
    type("ca");
    act(() => vi.advanceTimersByTime(SEARCH_PAUSE_MS - 1));
    expect(commit).not.toHaveBeenCalled();

    type("cam ");
    pause();
    pause();
    expect(commit.mock.calls).toEqual([["cam"]]);
  });

  it("does not search for the term already on screen", () => {
    render(<Field committed=" camiseta" />);

    pause();
    type("camiseta ");
    pause();
    expect(commit).not.toHaveBeenCalled();
  });

  it("searches right away on Enter, and not again after the pause", () => {
    render(<Field committed="" />);

    type("boné");
    fireEvent.submit(input());
    expect(commit.mock.calls).toEqual([["boné"]]);

    pause();
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("keeps what was typed while the results were on their way", () => {
    const { rerender } = render(<Field committed="" />);

    type("cam");
    pause();
    type("camis");
    pause();
    type("camiset");

    // Two answers arrive, both older than what the field holds.
    rerender(<Field committed="cam" />);
    expect(input()).toHaveValue("camiset");
    rerender(<Field committed="camis" />);
    expect(input()).toHaveValue("camiset");

    pause();
    expect(commit.mock.calls).toEqual([["cam"], ["camis"], ["camiset"]]);
  });

  it("asks again when another click took the place of the search", () => {
    const { rerender } = render(<Field committed="" />);

    type("cam");
    pause();
    rerender(<Field committed="" pending={false} />);
    expect(input()).toHaveValue("cam");

    pause();
    expect(commit.mock.calls).toEqual([["cam"], ["cam"]]);
  });

  it("follows the address when something else changes it", () => {
    const { rerender } = render(<Field committed="" />);

    type("cam");
    pause();
    rerender(<Field committed="cam" />);

    // The back button.
    rerender(<Field committed="" />);
    expect(input()).toHaveValue("");

    pause();
    expect(commit).toHaveBeenCalledTimes(1);
  });
});
