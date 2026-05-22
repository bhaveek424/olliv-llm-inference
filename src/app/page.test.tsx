// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Home from "./page";

describe("home page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the application shell", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ conversations: [] }),
      }),
    );

    render(<Home />);

    expect(
      screen.getByRole("heading", { name: "LLM Inference Logging" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "New Conversation" }),
    ).toBeInTheDocument();
  });
});
