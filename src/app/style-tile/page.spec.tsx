import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import StyleTilePage from "./page";

describe("the style tile", () => {
  it("has the target of the skip link", () => {
    render(<StyleTilePage />);

    expect(screen.getByRole("main")).toHaveAttribute("id", "conteudo");
    expect(screen.getByRole("main")).toHaveAttribute("tabindex", "-1");
  });
});
