// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Home from "./page";

describe("home page", () => {
  it("renders the application shell", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { name: "LLM Inference Logging" }),
    ).toBeInTheDocument();
  });
});
