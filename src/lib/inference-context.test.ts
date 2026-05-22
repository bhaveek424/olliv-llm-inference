import { describe, expect, it } from "vitest";

import { buildInferenceContext } from "./inference-context";

describe("Inference Context Builder", () => {
  it("includes recent Messages within the character budget", () => {
    const context = buildInferenceContext(
      [
        { role: "user", content: "old question" },
        { role: "assistant", content: "old answer" },
        { role: "user", content: "new question" },
      ],
      { maxCharacters: 100 },
    );

    expect(context).toEqual([
      { role: "user", content: "old question" },
      { role: "assistant", content: "old answer" },
      { role: "user", content: "new question" },
    ]);
  });

  it("drops older Messages when the budget is exceeded", () => {
    const context = buildInferenceContext(
      [
        { role: "user", content: "1111111111" },
        { role: "assistant", content: "2222222222" },
        { role: "user", content: "3333333333" },
      ],
      { maxCharacters: 25 },
    );

    expect(context).toEqual([
      { role: "assistant", content: "2222222222" },
      { role: "user", content: "3333333333" },
    ]);
  });

  it("always includes the newest user Message even when it exceeds the budget", () => {
    const context = buildInferenceContext(
      [
        { role: "user", content: "older" },
        {
          role: "user",
          content: "this newest user message is longer than the budget allows",
        },
      ],
      { maxCharacters: 10 },
    );

    expect(context).toEqual([
      {
        role: "user",
        content: "this newest user message is longer than the budget allows",
      },
    ]);
  });
});
